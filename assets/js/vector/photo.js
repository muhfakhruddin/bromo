export function attachPhoto(root) {
  root.innerHTML=`<label class="vw-upload"><input type="file" accept="image/jpeg,image/png,image/webp">
    <svg viewBox="0 0 36 36" aria-hidden="true"><path d="M3 11H10L13 7H23L26 11H33V30H3Z"/><circle cx="18" cy="20" r="6"/></svg>
    <span>Add a photo (optional)<small>JPEG, PNG or WebP · Up to 6 MiB</small></span></label>
    <p role="status"></p><button type="button" hidden>Remove photo</button>`;
  const input=root.querySelector('input'), remove=root.querySelector('button'), note=root.querySelector('p');
  let data, reader;
  function reset(){
    reader?.abort();reader=null;data=null;input.value='';remove.hidden=true;note.textContent='';
  }
  remove.onclick=reset;
  input.onchange=()=>{
    const file=input.files[0];
    reset();
    if(!file)return;
    if(!['image/png','image/jpeg','image/webp'].includes(file.type) || !file.size || file.size>6291456){
      note.textContent='Choose a JPEG, PNG or WebP up to 6 MiB.';return;
    }
    reader=new FileReader();
    note.textContent='Reading photo…';
    reader.onload=()=>{
      data=reader.result.split(',')[1];reader=null;
      remove.hidden=false;
      note.textContent='Photo attached · Avoid faces, names and house numbers.';
    };
    reader.onerror=()=>{reset();note.textContent='Unable to read photo.';};
    reader.readAsDataURL(file);
  };
  return {value:()=>data,busy:()=>!!reader};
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
