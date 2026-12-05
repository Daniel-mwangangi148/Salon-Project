(()=>{'use strict';
const eye='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
const eyeOff='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8"></path><path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a15.7 15.7 0 0 1-3.1 3.8M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7a10.5 10.5 0 0 0 4.1-.8"></path></svg>';
document.querySelectorAll('[data-password-toggle]').forEach(button=>{
  const input=document.getElementById(button.getAttribute('aria-controls'));
  if(!input)return;
  const render=show=>{
    button.innerHTML=show?eyeOff:eye;
    button.setAttribute('aria-label',show?'Hide password':'Show password');
    button.title=show?'Hide password':'Show password';
    button.setAttribute('aria-pressed',String(show));
  };
  render(false);
  button.addEventListener('click',()=>{
    const show=input.type==='password';
    input.type=show?'text':'password';
    render(show);
  });
});
})();
