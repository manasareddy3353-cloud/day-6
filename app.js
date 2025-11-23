// Simple client-only real-time chat demo using localStorage + BroadcastChannel
(function(){
  const LS_USERS = 'chat_users_v1'
  const LS_MESSAGES = 'chat_messages_v1'
  const LS_SESSION = 'chat_session_v1'
  const CHANNEL = new BroadcastChannel('chat_channel_v1')

  // Elements
  const authPanel = document.getElementById('authPanel')
  const chatPanel = document.getElementById('chatPanel')
  const registerForm = document.getElementById('registerForm')
  const loginForm = document.getElementById('loginForm')
  const showRegister = document.getElementById('showRegister')
  const showLogin = document.getElementById('showLogin')
  const toLogin = document.getElementById('toLogin')
  const toRegister = document.getElementById('toRegister')
  const authMessage = document.getElementById('authMessage')
  const currentUserEl = document.getElementById('currentUser')
  const presenceList = document.getElementById('presenceList')

  const messagesEl = document.getElementById('messages')
  const messageForm = document.getElementById('messageForm')
  const messageInput = document.getElementById('messageInput')
  const logoutBtn = document.getElementById('logoutBtn')

  // Helpers
  function loadUsers(){
    try{return JSON.parse(localStorage.getItem(LS_USERS) || '[]')}
    catch(e){return []}
  }
  function saveUsers(u){localStorage.setItem(LS_USERS, JSON.stringify(u))}

  function loadMessages(){
    try{return JSON.parse(localStorage.getItem(LS_MESSAGES) || '[]')}
    catch(e){return []}
  }
  function saveMessages(m){localStorage.setItem(LS_MESSAGES, JSON.stringify(m))}

  function setSession(user){sessionStorage.setItem(LS_SESSION, JSON.stringify(user))}
  function getSession(){try{return JSON.parse(sessionStorage.getItem(LS_SESSION))}catch(e){return null}}
  function clearSession(){sessionStorage.removeItem(LS_SESSION)}

  function show(el){el.classList.remove('hidden')}
  function hide(el){el.classList.add('hidden')}

  function sanitize(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}

  // UI toggles
  showRegister.addEventListener('click',()=>{showReg()})
  showLogin.addEventListener('click',()=>{showLog()})
  toLogin.addEventListener('click',showLog)
  toRegister.addEventListener('click',showReg)

  function showReg(){registerForm.classList.remove('hidden');loginForm.classList.add('hidden');showRegister.classList.add('active');showLogin.classList.remove('active');authMessage.textContent=''}
  function showLog(){loginForm.classList.remove('hidden');registerForm.classList.add('hidden');showLogin.classList.add('active');showRegister.classList.remove('active');authMessage.textContent=''}

  // Registration
  registerForm.addEventListener('submit',e=>{
    e.preventDefault()
    const name = document.getElementById('regName').value.trim()
    const email = document.getElementById('regEmail').value.trim().toLowerCase()
    const pass = document.getElementById('regPassword').value
    if(!name||!email||!pass){authMessage.textContent='Please fill all fields';return}
    const users = loadUsers()
    if(users.find(u=>u.email===email)){authMessage.textContent='Email already registered';return}
    users.push({id:Date.now(),name, email, pass})
    saveUsers(users)
    authMessage.style.color='green'
    authMessage.textContent='Registered — you can now login'
    registerForm.reset()
    showLog()
  })

  // Login
  loginForm.addEventListener('submit',e=>{
    e.preventDefault()
    const email = document.getElementById('loginEmail').value.trim().toLowerCase()
    const pass = document.getElementById('loginPassword').value
    const users = loadUsers()
    const u = users.find(x=>x.email===email && x.pass===pass)
    if(!u){authMessage.style.color='crimson';authMessage.textContent='Invalid credentials';return}
    setSession({id:u.id,name:u.name,email:u.email})
    authMessage.textContent=''
    openChatFor(u)
  })

  function openChatFor(user){
    hide(authPanel)
    show(chatPanel)
    currentUserEl.textContent = user.name
    updatePresence()
    renderMessages()
    CHANNEL.postMessage({type:'join',user:{id:user.id,name:user.name}})
  }

  // Messages
  function renderMessages(){
    const msgs = loadMessages()
    messagesEl.innerHTML = ''
    const me = getSession()
    msgs.forEach(m=>{
      const row = document.createElement('div')
      row.className = 'message-row ' + (me && m.userId===me.id? 'me':'')
      const bubble = document.createElement('div')
      bubble.className = 'message-bubble'
      bubble.innerHTML = `<div class="meta"><strong>${sanitize(m.userName)}</strong> · <span>${new Date(m.t).toLocaleTimeString()}</span></div><div>${sanitize(m.text)}</div>`
      row.appendChild(bubble)
      messagesEl.appendChild(row)
    })
    messagesEl.scrollTop = messagesEl.scrollHeight
  }

  messageForm.addEventListener('submit',e=>{
    e.preventDefault()
    const text = messageInput.value.trim()
    if(!text) return
    const me = getSession()
    if(!me) return
    const msg = {id:Date.now(),userId:me.id,userName:me.name,text, t:Date.now()}
    const msgs = loadMessages()
    msgs.push(msg)
    saveMessages(msgs)
    CHANNEL.postMessage({type:'message',payload:msg})
    messageInput.value = ''
    renderMessages()
  })

  // Presence and channel handling
  const PRESENCE_KEY = 'chat_presence_v1'
  function updatePresence(){
    const me = getSession()
    if(!me) return
    const now = Date.now()
    // announce presence via channel; we also store an ephemeral entry in localStorage for others
    CHANNEL.postMessage({type:'presence',user:{id:me.id,name:me.name},t:now})
  }

  // Keep presence map in-memory from events
  const presence = new Map()
  function refreshPresenceUI(){
    const names = Array.from(presence.values()).map(p=>sanitize(p.name))
    presenceList.textContent = names.length? 'Online: ' + names.join(', '): ''
  }

  CHANNEL.addEventListener('message', ev=>{
    const msg = ev.data
    if(!msg || !msg.type) return
    if(msg.type==='message'){
      // new message from another tab
      const msgs = loadMessages()
      // ensure message is present (in case multiple tabs send)
      if(!msgs.find(m=>m.id===msg.payload.id)){
        msgs.push(msg.payload)
        saveMessages(msgs)
      }
      renderMessages()
    } else if(msg.type==='presence' || msg.type==='join'){
      presence.set(msg.user.id, {name:msg.user.name,t:Date.now()})
      refreshPresenceUI()
    } else if(msg.type==='leave'){
      presence.delete(msg.user.id)
      refreshPresenceUI()
    }
  })

  // announce leave on unload
  window.addEventListener('beforeunload', ()=>{
    const me = getSession()
    if(me) CHANNEL.postMessage({type:'leave',user:{id:me.id}})
  })

  // Logout
  logoutBtn.addEventListener('click', ()=>{
    const me = getSession()
    if(me) CHANNEL.postMessage({type:'leave',user:{id:me.id}})
    clearSession()
    hide(chatPanel); show(authPanel)
  })

  // initialize: if already logged in, go to chat
  (function init(){
    const session = getSession()
    if(session){openChatFor(session);return}
    showReg()
  })()

})();
