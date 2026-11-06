const dialog=document.querySelector('.lightbox'),dialogImage=dialog.querySelector('img'),toast=document.querySelector('.toast');
document.addEventListener('click',async event=>{
  const shot=event.target.closest('[data-lightbox]');
  if(shot){dialogImage.src=shot.dataset.lightbox;dialogImage.alt=shot.querySelector('img')?.alt||'Universal Operator product screenshot';dialog.showModal();return;}
  if(event.target.closest('[data-close-lightbox]')){dialog.close();return;}
  if(event.target.closest('[data-copy-checksum]')){try{await navigator.clipboard.writeText(document.querySelector('#checksum').textContent);toast.textContent='Checksum copied.';}catch{toast.textContent='Select the checksum to copy it.';}toast.hidden=false;setTimeout(()=>toast.hidden=true,2500);}
});
dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
