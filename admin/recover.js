(()=>{'use strict';
const store=window.HairBySaraDataStore,requestForm=document.querySelector('#recovery-request-form'),passwordForm=document.querySelector('#recovery-password-form'),message=document.querySelector('#recovery-message'),requestButton=requestForm.querySelector('button[type="submit"]'),resendButton=document.querySelector('#resend-recovery-code');
let recoveryVerified=false;
if(location.protocol==='file:'){message.textContent='Password recovery needs the salon site opened on localhost or its hosted address.';requestButton.disabled=true;return}
const codeField=passwordForm.querySelector('[data-recovery-code]'),codeInput=passwordForm.elements.code;
async function initializeRecovery(){
  const hasRecoveryLink=location.hash.includes('type=recovery')&&location.hash.includes('access_token=');
  try{
    if(hasRecoveryLink){
      const user=await store.getUser();
      if(!user||!await store.isOwner()){await store.signOut();message.textContent='This recovery link is not for the authorized owner account.';return}
      recoveryVerified=true;passwordForm.elements.email.value=user.email||'';requestForm.hidden=true;passwordForm.hidden=false;
      codeField.hidden=true;codeInput.required=false;resendButton.hidden=true;
      message.textContent='Recovery link verified. Choose a new password below.';
      return;
    }
    if(await store.isOwner())location.replace('../dashboard/');
  }catch(error){message.textContent=error.message||'The recovery link could not be verified. Request a new reset email.'}
}
void initializeRecovery();
async function sendCode(email){
  requestButton.disabled=true;resendButton.disabled=true;message.textContent='Sending code…';
  try{
    const {error}=await store.requestPasswordRecovery(email);if(error)throw error;
    passwordForm.elements.email.value=email;requestForm.hidden=true;passwordForm.hidden=false;
    message.textContent='If this email belongs to the authorized owner account, a reset code has been sent.';
  }catch(error){console.error('Owner password recovery email failed:',error);message.textContent='The reset email could not be sent right now. Please try again later.'}
  finally{requestButton.disabled=false;resendButton.disabled=false}
}
requestForm.onsubmit=async event=>{event.preventDefault();await sendCode(requestForm.elements.email.value.trim())};
resendButton.onclick=async()=>sendCode(passwordForm.elements.email.value.trim());
passwordForm.onsubmit=async event=>{
  event.preventDefault();message.textContent='';
  const email=passwordForm.elements.email.value.trim(),code=passwordForm.elements.code.value.trim(),newPassword=passwordForm.elements.newPassword.value,confirmation=passwordForm.elements.confirmPassword.value,button=passwordForm.querySelector('button[type="submit"]');
  if(newPassword!==confirmation){message.textContent='The new passwords do not match.';return}
  if(newPassword.length<12){message.textContent='Choose a password with at least 12 characters.';return}
  button.disabled=true;resendButton.disabled=true;button.textContent='Verifying code…';
  try{
    if(!recoveryVerified){await store.verifyPasswordRecovery(email,code);recoveryVerified=true}
    button.textContent='Updating password…';
    await store.setRecoveredPassword(newPassword);
    message.textContent='Your password has been reset. Opening the owner dashboard…';
    passwordForm.reset();setTimeout(()=>location.assign('../dashboard/'),900);
  }catch(error){message.textContent=error.message||'The code could not be verified. Request a new code and try again.'}
  finally{button.disabled=false;resendButton.disabled=false;button.textContent='Verify code and reset password'}
};
})();
