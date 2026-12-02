'use strict';
// Offline spreadsheet reader: CSV and standard, unencrypted .xlsx workbooks.
window.PlayerFiles = (() => {
  function csvRows(source, delimiter) {
    const rows=[];let row=[],value='',quoted=false;
    for(let i=0;i<source.length;i++){
      const c=source[i];
      if(c==='"'){if(quoted&&source[i+1]==='"'){value+='"';i++;}else if(quoted||!value)quoted=!quoted;else throw Error('Invalid CSV quoting.');}
      else if(!quoted&&(c===delimiter||c==='\r'||c==='\n')){
        row.push(value);value='';if(c!==delimiter){rows.push(row);row=[];if(c==='\r'&&source[i+1]==='\n')i++;}
      }else value+=c;
    }
    if(quoted)throw Error('Invalid CSV quoting.');
    if(value||row.length){row.push(value);rows.push(row);}return rows;
  }
  const normalize=value=>String(value??'').replace(/^\ufeff/,'').trim().toLowerCase();
  function columns(row){return {
    name:row.findIndex(x=>['name','player','player name','nama','nama pemain'].includes(normalize(x))),
    sex:row.findIndex(x=>['sex','gender','jantina','f/m','m/f'].includes(normalize(x)))
  };}
  function playersFromRows(rows){
    const first=rows.findIndex(row=>row.some(x=>String(x??'').trim()));
    if(first<0)throw Error('The file is empty.');
    const indexes=columns(rows[first]);if(indexes.name<0||indexes.sex<0)throw Error('Use Name and Sex column headings.');
    const players=[];
    for(let i=first+1;i<rows.length;i++){
      const row=rows[i];if(!row.some(x=>String(x??'').trim()))continue;
      const name=String(row[indexes.name]??'').trim(),sex=normalize(row[indexes.sex]);
      if(!name||name.length>100||/[\r\n]/.test(name))throw Error('Invalid player name on row '+(i+1)+'.');
      const gender=['f','female','perempuan','wanita'].includes(sex)?'female':['m','male','lelaki','l'].includes(sex)?'male':null;
      if(!gender)throw Error('Use F or M in the Sex column on row '+(i+1)+'.');
      players.push({name,gender});
    }
    if(!players.length)throw Error('No players found.');return players;
  }
  const xml=source=>{
    const document=new DOMParser().parseFromString(source,'application/xml');
    if(document.getElementsByTagName('parsererror').length)throw Error('Invalid Excel worksheet.');return document;
  };
  const tags=(node,name)=>[...node.getElementsByTagNameNS('*',name)];
  async function unzip(buffer){
    const bytes=new Uint8Array(buffer),view=new DataView(buffer),decoder=new TextDecoder();
    let end=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(view.getUint32(i,true)===0x06054b50){end=i;break;}
    if(end<0)throw Error('Invalid Excel file.');
    const count=view.getUint16(end+10,true);let position=view.getUint32(end+16,true),total=0;const files=new Map();
    if(count>2000)throw Error('Excel file is too large.');
    for(let i=0;i<count;i++){
      if(position+46>bytes.length||view.getUint32(position,true)!==0x02014b50)throw Error('Invalid Excel file.');
      const flags=view.getUint16(position+8,true),method=view.getUint16(position+10,true),size=view.getUint32(position+20,true),unpacked=view.getUint32(position+24,true),nameLength=view.getUint16(position+28,true),extra=view.getUint16(position+30,true),comment=view.getUint16(position+32,true),offset=view.getUint32(position+42,true);
      const name=decoder.decode(bytes.slice(position+46,position+46+nameLength));position+=46+nameLength+extra+comment;
      if(!name.startsWith('xl/'))continue;
      total+=unpacked;if(unpacked>16000000||total>32000000)throw Error('Excel file is too large.');
      if(flags&1)throw Error('Use an unencrypted Excel file.');
      if(offset+30>bytes.length||view.getUint32(offset,true)!==0x04034b50)throw Error('Invalid Excel file.');
      const start=offset+30+view.getUint16(offset+26,true)+view.getUint16(offset+28,true);
      if(start+size>bytes.length)throw Error('Invalid Excel file.');
      files.set(name,async()=>{
        let output=bytes.slice(start,start+size);
        if(method===8){
          let stream;try{stream=new DecompressionStream('deflate-raw');}catch{throw Error('This browser cannot read XLSX. Save the Excel file as CSV instead.');}
          const reader=new Blob([output]).stream().pipeThrough(stream).getReader();const chunks=[];let length=0;
          try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>16000000||length>unpacked){await reader.cancel();throw Error('Excel file is too large.');}chunks.push(value);}}finally{reader.releaseLock();}
          output=new Uint8Array(length);let at=0;for(const chunk of chunks){output.set(chunk,at);at+=chunk.length;}
        }else if(method!==0)throw Error('Unsupported Excel compression. Save as CSV instead.');
        if(output.length!==unpacked)throw Error('Invalid Excel file.');return decoder.decode(output);
      });
    }return files;
  }
  async function xlsxRows(buffer){
    const files=await unzip(buffer),read=async path=>{if(!files.has(path))throw Error('Invalid Excel workbook.');return xml(await files.get(path)());};
    const workbook=await read('xl/workbook.xml'),relationships=await read('xl/_rels/workbook.xml.rels');
    const sheets=tags(workbook,'sheet');let path;
    for(const sheet of sheets){const id=sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||sheet.getAttribute('r:id');const rel=tags(relationships,'Relationship').find(node=>node.getAttribute('Id')===id&&node.getAttribute('Type').endsWith('/worksheet'));if(!rel)continue;
      const target=rel.getAttribute('Target');const parts=(target.startsWith('/')?target.slice(1):'xl/'+target).split('/'),normalized=[];for(const part of parts){if(part==='..')normalized.pop();else if(part&&part!=='.')normalized.push(part);}path=normalized.join('/');break;
    }
    if(!path)throw Error('No Excel worksheet found.');
    const shared=files.has('xl/sharedStrings.xml')?tags(await read('xl/sharedStrings.xml'),'si').map(si=>tags(si,'t').map(t=>t.textContent).join('')):[];
    const worksheet=await read(path),rows=[];
    for(const row of tags(worksheet,'row')){
      const values=[];
      for(const cell of tags(row,'c')){
        const ref=cell.getAttribute('r')||'',letters=ref.match(/^[A-Z]+/);let index=values.length;
        if(letters){index=0;for(const c of letters[0])index=index*26+c.charCodeAt(0)-64;index--;}
        const type=cell.getAttribute('t'),value=tags(cell,'v')[0]?.textContent||'';
        values[index]=type==='s'?(shared[Number(value)]??''):type==='inlineStr'?tags(cell,'t').map(t=>t.textContent).join(''):value;
      }rows.push(values);
    }return rows;
  }
  async function read(file){
    if(file.size>10000000)throw Error('Choose a file smaller than 10 MB.');
    if(/\.xlsx$/i.test(file.name))return playersFromRows(await xlsxRows(await file.arrayBuffer()));
    if(!/\.(csv|tsv)$/i.test(file.name))throw Error('Choose an XLSX or CSV file. For XLS, save as XLSX or CSV first.');
    const text=(await file.text()).replace(/^\ufeff/,'');
    for(const delimiter of [',',';','\t']){let rows;try{rows=csvRows(text,delimiter);}catch{continue;}const first=rows.find(row=>row.some(x=>String(x).trim()));if(first&&columns(first).name>=0&&columns(first).sex>=0)return playersFromRows(rows);}
    throw Error('Use Name and Sex column headings.');
  }
  return {read,playersFromRows,csvRows,xlsxRows};
})();
