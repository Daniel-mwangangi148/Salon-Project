(()=>{'use strict';
document.querySelectorAll('[data-password-toggle]').forEach(button=>{
  const input=document.getElementById(button.getAttribute('aria-controls'));
  if(!input)return;
  button.addEventListener('click',()=>{
    const show=input.type==='password';
    input.type=show?'text':'password';
    button.textContent=show?'Hide password':'Show password';
    button.setAttribute('aria-pressed',String(show));
  });
});
})();
