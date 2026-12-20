const authScreen = document.getElementById("authScreen");
const authForm = document.getElementById("authForm");
const authTitle = document.getElementById("authTitle");
const authDescription = document.getElementById("authDescription");
const authSubmit = document.getElementById("authSubmit");
const authFeedback = document.getElementById("authFeedback");
const authSwitch = document.getElementById("authSwitch");
const authSwitchText = document.getElementById("authSwitchText");
const nameField = document.getElementById("nameField");
const nameInput = document.getElementById("nameInput");
const emailInput = document.getElementById("emailInput");
const passwordInput = document.getElementById("passwordInput");
const appShell = document.getElementById("appShell");
const form = document.getElementById("composerForm");
const input = document.getElementById("messageInput");
const suggestions = document.getElementById("suggestions");
const conversation = document.getElementById("conversation");
const chatShell = document.getElementById("chatShell");
const conversationList = document.getElementById("conversationList");
const newChat = document.getElementById("newChat");
const menuButton = document.getElementById("menuButton");
const sidebar = document.getElementById("sidebar");
const profile = document.querySelector(".profile");
const profileName = document.getElementById("profileName");
const profileAvatar = document.getElementById("profileAvatar");
const sendButton = document.getElementById("sendButton");

const state = {
  supabase: null,
  user: null,
  threads: [],
  activeThreadId: null,
  messages: [],
  authMode: "signin",
  sending: false
};

function setAuthFeedback(message, isSuccess = false) {
  authFeedback.textContent = message;
  authFeedback.classList.toggle("success", isSuccess);
}

function setAuthMode(mode) {
  state.authMode = mode;
  const isSignup = mode === "signup";
  authTitle.textContent = isSignup ? "Create your account" : "Welcome back";
  authDescription.textContent = isSignup
    ? "Create an account to save and revisit your conversations."
    : "Sign in to continue to your personal AI workspace.";
  authSubmit.textContent = isSignup ? "Create account" : "Sign in";
  authSwitchText.textContent = isSignup ? "Already have an account?" : "New to NEXORA?";
  authSwitch.textContent = isSignup ? "Sign in" : "Create an account";
  nameField.hidden = !isSignup;
  nameInput.required = isSignup;
  passwordInput.autocomplete = isSignup ? "new-password" : "current-password";
  setAuthFeedback("");
}

function showSignedOut(message = "") {
  state.user = null;
  state.threads = [];
  state.activeThreadId = null;
  state.messages = [];
  appShell.hidden = true;
  authScreen.hidden = false;
  renderMessages();
  renderThreads();
  if (message) setAuthFeedback(message, true);
}

function showSignedIn(user) {
  state.user = user;
  appShell.hidden = false;
  authScreen.hidden = true;
  const displayName = user.user_metadata?.display_name || user.email || "Your account";
  profileName.textContent = displayName;
  profileAvatar.textContent = displayName
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("") || "N";
}

function renderThreads() {
  conversationList.replaceChildren();
  for (const thread of state.threads) {
    const button = document.createElement("button");
    button.className = `chat-link${thread.id === state.activeThreadId ? " active" : ""}`;
    button.type = "button";
    button.dataset.threadId = thread.id;
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4Z"/></svg><span></span>';
    button.querySelector("span").textContent = thread.title || "New conversation";
    conversationList.appendChild(button);
  }
}

function renderMessages() {
  conversation.replaceChildren();
  chatShell.classList.toggle("has-messages", state.messages.length > 0);
  for (const message of state.messages) {
    const element = document.createElement("div");
    element.className = `message ${message.role === "user" ? "user" : "assistant"}`;
    element.textContent = message.content;
    conversation.appendChild(element);
  }
  chatShell.scrollTo({ top: chatShell.scrollHeight, behavior: "smooth" });
}

async function loadThreads() {
  const { data, error } = await state.supabase
    .from("chat_threads")
    .select("id,title,messages,updated_at")
    .order("updated_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  state.threads = data || [];
  renderThreads();
}

async function persistThread() {
  if (state.activeThreadId) {
    const { error } = await state.supabase
      .from("chat_threads")
      .update({ messages: state.messages, updated_at: new Date().toISOString() })
      .eq("id", state.activeThreadId);
    if (error) throw error;
    const index = state.threads.findIndex((thread) => thread.id === state.activeThreadId);
    if (index >= 0) state.threads[index] = { ...state.threads[index], messages: state.messages, updated_at: new Date().toISOString() };
  } else {
    const firstMessage = state.messages.find((message) => message.role === "user")?.content || "New conversation";
    const title = firstMessage.length > 56 ? `${firstMessage.slice(0, 53)}...` : firstMessage;
    const { data, error } = await state.supabase
      .from("chat_threads")
      .insert({ title, messages: state.messages })
      .select("id,title,messages,updated_at")
      .single();
    if (error) throw error;
    state.activeThreadId = data.id;
    state.threads.unshift(data);
  }
  state.threads.sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
  renderThreads();
}

function showInlineError(message) {
  const error = document.createElement("div");
  error.className = "message assistant inline-error";
  error.textContent = message;
  conversation.appendChild(error);
  chatShell.scrollTo({ top: chatShell.scrollHeight, behavior: "smooth" });
}

async function sendMessage(message) {
  const trimmed = message.trim();
  if (!trimmed || state.sending) return;

  state.messages.push({ role: "user", content: trimmed });
  renderMessages();
  input.value = "";
  resizeInput();
  state.sending = true;
  sendButton.disabled = true;

  const typing = document.createElement("div");
  typing.className = "message assistant typing";
  typing.innerHTML = "<i></i><i></i><i></i>";
  conversation.appendChild(typing);

  try {
    await persistThread();
    const { data: { session }, error: sessionError } = await state.supabase.auth.getSession();
    if (sessionError) throw sessionError;
    if (!session) throw new Error("Your session expired. Please sign in again.");

    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`
      },
      body: JSON.stringify({ messages: state.messages.slice(-20) })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "NEXORA could not reply. Please try again.");
    if (typeof result.reply !== "string" || !result.reply.trim()) throw new Error("NEXORA returned an empty reply. Please try again.");

    state.messages.push({ role: "assistant", content: result.reply });
    await persistThread();
    renderMessages();
  } catch (error) {
    typing.remove();
    showInlineError(error.message || "Something went wrong. Please try again.");
  } finally {
    state.sending = false;
    sendButton.disabled = false;
    input.focus();
  }
}

function resizeInput() {
  input.style.height = "48px";
  input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
}

authSwitch.addEventListener("click", () => {
  setAuthMode(state.authMode === "signin" ? "signup" : "signin");
});

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!state.supabase) {
    setAuthFeedback("App setup is incomplete. Follow the setup steps in the project README.");
    return;
  }

  authSubmit.disabled = true;
  setAuthFeedback(state.authMode === "signup" ? "Creating your account..." : "Signing in...");
  try {
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    if (state.authMode === "signup") {
      const { data, error } = await state.supabase.auth.signUp({
        email,
        password,
        options: { data: { display_name: nameInput.value.trim() } }
      });
      if (error) throw error;
      if (!data.session) {
        setAuthFeedback("Check your email to confirm your account, then sign in.", true);
      } else {
        setAuthFeedback("Account created. Loading your workspace...", true);
      }
    } else {
      const { error } = await state.supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      setAuthFeedback("Signed in. Loading your workspace...", true);
    }
  } catch (error) {
    setAuthFeedback(error.message || "Authentication failed. Please try again.");
  } finally {
    authSubmit.disabled = false;
  }
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  void sendMessage(input.value);
});

input.addEventListener("input", resizeInput);
input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});

suggestions.addEventListener("click", (event) => {
  const button = event.target.closest(".suggestion");
  if (button) void sendMessage(button.dataset.prompt);
});

conversationList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-thread-id]");
  if (!button) return;
  const thread = state.threads.find((item) => item.id === button.dataset.threadId);
  if (!thread) return;
  state.activeThreadId = thread.id;
  state.messages = Array.isArray(thread.messages) ? thread.messages : [];
  renderThreads();
  renderMessages();
  sidebar.classList.remove("open");
});

newChat.addEventListener("click", () => {
  state.activeThreadId = null;
  state.messages = [];
  renderThreads();
  renderMessages();
  input.value = "";
  input.focus();
  sidebar.classList.remove("open");
});

menuButton.addEventListener("click", () => {
  sidebar.classList.toggle("open");
});

profile.addEventListener("click", async () => {
  const { error } = await state.supabase.auth.signOut();
  if (error) setAuthFeedback(error.message);
});

document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    newChat.click();
  }
});

async function initialize() {
  try {
    const configResponse = await fetch("/api/config");
    const config = await configResponse.json().catch(() => ({}));
    if (!configResponse.ok || !config.supabaseUrl || !config.supabaseAnonKey) {
      throw new Error(config.error || "Add the Supabase environment variables and deploy the app to finish setup.");
    }
    if (!window.supabase?.createClient) {
      throw new Error("The authentication library could not load. Check your network connection and reload.");
    }

    state.supabase = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);
    state.supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        showSignedOut();
      } else if (session && event === "SIGNED_IN") {
        showSignedIn(session.user);
        loadThreads().catch((error) => showInlineError(`Could not load saved chats: ${error.message}`));
      }
    });

    const { data, error } = await state.supabase.auth.getSession();
    if (error) throw error;
    if (data.session) {
      showSignedIn(data.session.user);
      await loadThreads();
    }
  } catch (error) {
    setAuthFeedback(error.message || "Could not initialize NEXORA. Please reload.");
  }
}

void initialize();
