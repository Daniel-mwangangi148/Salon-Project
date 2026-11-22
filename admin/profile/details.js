(()=>{'use strict';
const store=window.HairBySaraDataStore;
const form=document.querySelector('#profile-form'),message=document.querySelector('#profile-message'),button=form.querySelector('button[type="submit"]'),editButton=document.querySelector('#edit-profile');
if(location.protocol==='file:')return;
async function protectOwnerPage(){
  try{
    const user=await store.getUser();
    if(!user||!await store.isOwner()){location.replace('../login/');return}
    document.querySelector('#profile-email').textContent=user.email||'Not provided';
    document.querySelector('#profile-phone').textContent=user.user_metadata?.phone||user.user_metadata?.phone_number||user.phone||'0413 325 647';
  }catch{location.replace('../login/')}
}
void protectOwnerPage();
editButton.onclick=async()=>{
  try{
    const user=await store.getUser();
    if(!user||!await store.isOwner()){location.replace('../login/');return}
    form.elements.email.value=user.email||'';
    form.elements.phone.value=user.user_metadata?.phone||user.user_metadata?.phone_number||user.phone||'0413 325 647';
    message.textContent='';form.hidden=false;editButton.hidden=true;form.elements.email.focus();
  }catch{location.replace('../login/')}
};
document.querySelector('#cancel-profile-edit').onclick=()=>{form.reset();form.hidden=true;editButton.hidden=false;message.textContent=''};
form.onsubmit=async event=>{
  event.preventDefault();message.textContent='';button.disabled=true;button.textContent='Saving…';
  try{
    const result=await store.updateOwnerProfile({email:form.elements.email.value.trim(),phone:form.elements.phone.value.trim()});
    const user=await store.getUser();
    document.querySelector('#profile-email').textContent=user?.email||form.elements.email.value.trim();
    document.querySelector('#profile-phone').textContent=form.elements.phone.value.trim()||'Not provided';
    if(result.emailChangeRequested)message.textContent='Phone number saved. Check your email to confirm the login email change if prompted.';
    else message.textContent='Profile details saved.';
    form.hidden=true;editButton.hidden=false;
  }catch(error){message.textContent=error.message||'Profile details could not be saved. Please try again.'}
  finally{button.disabled=false;button.textContent='Save profile details'}
};
})();
