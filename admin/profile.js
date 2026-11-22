(()=>{'use strict';
const store=window.HairBySaraDataStore,form=document.querySelector('#change-password-form'),message=document.querySelector('#profile-message'),button=form.querySelector('button[type="submit"]');
if(location.protocol==='file:'){message.textContent='Open the owner profile through the salon site on localhost or its hosted address.';button.disabled=true;return}
async function protectOwnerPage(){
  try{
    const user=await store.getUser();
    if(!user||!await store.isOwner()){location.replace('../../login/');return}
    document.querySelector('#profile-email').textContent=user.email||'Owner account';
  }catch{location.replace('../../login/')}
}
void protectOwnerPage();
form.onsubmit=async event=>{
  event.preventDefault();message.textContent='';
  const current=form.elements.currentPassword.value,newPassword=form.elements.newPassword.value,confirmation=form.elements.confirmPassword.value;
  if(newPassword!==confirmation){message.textContent='The new passwords do not match.';return}
  if(newPassword.length<12){message.textContent='Choose a password with at least 12 characters.';return}
  button.disabled=true;button.textContent='Updating password…';
  try{
    await store.changeOwnerPassword(current,newPassword);
    form.reset();message.textContent='Your password has been changed.';
  }catch(error){message.textContent=error.message||'The password could not be changed. Please try again.'}
  finally{button.disabled=false;button.textContent='Change password'}
};
const logout=document.querySelector('#owner-logout');if(logout)logout.onclick=async()=>{try{await store.signOut()}finally{location.replace('../../login/')}};
})();
