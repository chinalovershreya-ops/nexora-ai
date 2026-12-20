const form = document.getElementById("composerForm");
const input = document.getElementById("messageInput");
const suggestions = document.getElementById("suggestions");
const conversation = document.getElementById("conversation");
const chatShell = document.getElementById("chatShell");
const newChat = document.getElementById("newChat");
const menuButton = document.getElementById("menuButton");
const sidebar = document.getElementById("sidebar");

const responses = [
  "I’d be happy to help with that. Let’s break it into a clear, practical plan and focus on the outcome that matters most.",
  "Here’s a useful way to approach it: define the goal, identify the next three actions, and remove anything that doesn’t move you forward.",
  "Absolutely. I can help you explore the idea, structure the details, and turn it into something actionable."
];

function resizeInput() {
  input.style.height = "48px";
  input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
}

function escapeHtml(value) {
  const element = document.createElement("div");
  element.textContent = value;
  return element.innerHTML;
}

function startConversation(message) {
  chatShell.classList.add("has-messages");

  const userMessage = document.createElement("div");
  userMessage.className = "message user";
  userMessage.innerHTML = escapeHtml(message);
  conversation.appendChild(userMessage);

  const typing = document.createElement("div");
  typing.className = "message assistant typing";
  typing.innerHTML = "<i></i><i></i><i></i>";
  conversation.appendChild(typing);
  chatShell.scrollTo({ top: chatShell.scrollHeight, behavior: "smooth" });

  setTimeout(() => {
    typing.remove();
    const reply = document.createElement("div");
    reply.className = "message assistant";
    reply.innerHTML = escapeHtml(
      responses[Math.floor(Math.random() * responses.length)]
    );
    conversation.appendChild(reply);
    chatShell.scrollTo({ top: chatShell.scrollHeight, behavior: "smooth" });
  }, 700);
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const message = input.value.trim();
  if (!message) return;
  input.value = "";
  resizeInput();
  startConversation(message);
});

input.addEventListener("input", resizeInput);

suggestions.addEventListener("click", (event) => {
  const button = event.target.closest(".suggestion");
  if (!button) return;
  startConversation(button.dataset.prompt);
});

newChat.addEventListener("click", () => {
  conversation.innerHTML = "";
  chatShell.classList.remove("has-messages");
  input.value = "";
  input.focus();
  sidebar.classList.remove("open");
});

menuButton.addEventListener("click", () => {
  sidebar.classList.toggle("open");
});

document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    newChat.click();
  }
});
