export function attachPhoto(root,hd=false) {
  root.innerHTML=`<label class="vw-upload"><input type="file" accept="image/jpeg,image/png,image/webp">
    <svg viewBox="0 0 36 36" aria-hidden="true"><path d="M3 11H10L13 7H23L26 11H33V30H3Z"/><circle cx="18" cy="20" r="6"/></svg>
    <span>Tambahkan foto (opsional)<small>JPEG, PNG atau WebP · Maksimal 6 MiB</small></span></label>
    <p role="status"></p><button type="button" hidden>Hapus foto</button>`;
  const input=root.querySelector('input'), remove=root.querySelector('button'), note=root.querySelector('p');
  let data, version=0, reading=false;
  function reset(){
    version++;reading=false;data=null;input.value='';remove.hidden=true;note.textContent='';
  }
  remove.onclick=reset;
  input.onchange=async()=>{
    const file=input.files[0];
    reset();
    if(!file)return;
    if(!['image/png','image/jpeg','image/webp'].includes(file.type) || !file.size || file.size>6291456){
      note.textContent='Pilih JPEG, PNG atau WebP maksimal 6 MiB.';return;
    }
    const id=version;
    let image;
    reading=true;
    note.textContent='Menyiapkan foto privat…';
    try{
      image=await createImageBitmap(file,{imageOrientation:'from-image'});
      if(id!==version)return;
      if(image.width*image.height>20000000)throw Error();
      const scale=Math.min(1,(hd?2048:1024)/Math.max(image.width,image.height));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(image.width*scale));
      canvas.height=Math.max(1,Math.round(image.height*scale));
      const context=canvas.getContext('2d',{alpha:false});
      context.fillStyle='#fff';
      context.fillRect(0,0,canvas.width,canvas.height);
      context.drawImage(image,0,0,canvas.width,canvas.height);
      for(const quality of hd?[.94,.89,.82,.74,.65,.55]:[.9]){
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
        if(id!==version)return;
        if(!blob||blob.type!=='image/jpeg'||blob.size>2097152)continue;
        const encoded=await new Promise((resolve,reject)=>{
          const reader=new FileReader();
          reader.onload=()=>resolve(reader.result);
          reader.onerror=()=>reject(reader.error);
          reader.readAsDataURL(blob);
        });
        if(id!==version)return;
        data=encoded.split(',')[1];
        break;
      }
      if(!data)throw Error();
      remove.hidden=false;
      note.textContent='Foto terlampir · Hindari wajah, nama, dan nomor rumah.';
    }catch{
      if(id===version)note.textContent='Pilih gambar yang valid maksimal 20 megapiksel.';
    }finally{
      image?.close();
      if(id===version)reading=false;
    }
  };
  return {value:()=>data,busy:()=>reading};
}

export function viewPhoto(app,id,button) {
  button.onclick=async()=>{
    const dialog=document.createElement('dialog');
    dialog.className='vw-dialog';
    dialog.setAttribute('aria-label','Private observation photo');
    dialog.innerHTML='<button type="button">Close</button><p role="status">Loading private photo…</p>';
    document.body.append(dialog);
    let url;
    dialog.onclose=()=>{if(url)URL.revokeObjectURL(url);dialog.remove();};
    dialog.querySelector('button').onclick=()=>dialog.close();
    dialog.showModal();
    try{
      const blob=await app.api.photo(id);
      if(!dialog.open)return;
      const image=new Image();
      image.alt='Submitted observation';
      image.src=url=URL.createObjectURL(blob);
      dialog.querySelector('p').replaceWith(image);
    }catch{dialog.querySelector('p').textContent='Photo unavailable.';}
  };
}
