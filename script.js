const inputBox = document.getElementById("input-box");
const subtaskInput = document.getElementById("subtask-input");
const chipsContainer = document.getElementById("chips-container");
const listContainer = document.getElementById("list-container");
const composer = document.getElementById("composer");
const composerRow = document.querySelector(".composer__row");
const composerWarning = document.getElementById("composer-warning");
const categorySelect = document.getElementById("category-select");
const tabsNav = document.getElementById("tabs");
const tabIndicator = document.getElementById("tab-indicator");
const emptyState = document.getElementById("empty-state");
const remainingLabel = document.getElementById("remaining-label");
const todayDate = document.getElementById("today-date");

const STORAGE_KEY = "todo-data-v3";
const CATEGORY_LABELS = { work: "Business", personal: "Personal" };
const INDICATOR_COLOR = { all: "var(--all)", work: "var(--work)", personal: "var(--personal)" };
const MAX_TITLE_LENGTH = 100;

let tasks = [];
let pendingSubtasks = [];
let activeCategory = "work";
let activeFilter = "all";
let warningTimer = null;

/* ---------- date header ---------- */
todayDate.textContent = new Date().toLocaleDateString("en-US", {
    weekday: "long", year: "numeric", month: "long", day: "numeric"
});

/* ---------- category picker (composer) ---------- */
categorySelect.addEventListener("click", (e) => {
    const btn = e.target.closest(".cat-btn");
    if(!btn) return;
    activeCategory = btn.dataset.cat;
    [...categorySelect.querySelectorAll(".cat-btn")].forEach(b => {
        b.classList.toggle("is-active", b === btn);
        b.setAttribute("aria-checked", b === btn ? "true" : "false");
    });
});

/* ---------- filter tabs ---------- */
tabsNav.addEventListener("click", (e) => {
    const tab = e.target.closest(".tab");
    if(!tab) return;
    activeFilter = tab.dataset.filter;
    [...tabsNav.querySelectorAll(".tab")].forEach(t => {
        t.setAttribute("aria-selected", t === tab ? "true" : "false");
    });
    moveIndicator(tab);
    render();
});

function moveIndicator(tab){
    const tabRect = tab.getBoundingClientRect();
    const navRect = tabsNav.getBoundingClientRect();
    const width = tabRect.width * 0.5;
    tabIndicator.style.width = width + "px";
    tabIndicator.style.transform = `translateX(${tabRect.left - navRect.left + (tabRect.width - width) / 2}px)`;
    tabIndicator.style.background = INDICATOR_COLOR[tab.dataset.filter];
}

window.addEventListener("resize", () => {
    const current = tabsNav.querySelector('.tab[aria-selected="true"]');
    if(current) moveIndicator(current);
});

/* ---------- subtask chip builder ---------- */
subtaskInput.addEventListener("keydown", (e) => {
    if(e.key !== "Enter") return;
    e.preventDefault();
    const text = subtaskInput.value.trim();
    if(text === "") return;
    pendingSubtasks.push(text);
    subtaskInput.value = "";
    renderChips();
    hideWarning();
});

subtaskInput.addEventListener("input", hideWarning);

chipsContainer.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if(!btn) return;
    const index = Number(btn.dataset.index);
    pendingSubtasks.splice(index, 1);
    renderChips();
});

function renderChips(){
    chipsContainer.innerHTML = "";
    pendingSubtasks.forEach((text, index) => {
        const chip = document.createElement("span");
        chip.className = "chip";
        chip.innerHTML = `<span></span><button type="button" data-index="${index}" aria-label="Remove step">&times;</button>`;
        chip.querySelector("span").textContent = text;
        chipsContainer.appendChild(chip);
    });
}

/* ---------- validation warnings ---------- */
function showWarning(message){
    composerWarning.textContent = message;
    composerWarning.classList.add("show");
    composerRow.classList.remove("invalid");
    void composerRow.offsetWidth; // restart shake animation if triggered again
    composerRow.classList.add("invalid");

    clearTimeout(warningTimer);
    warningTimer = setTimeout(hideWarning, 3500);
}

function hideWarning(){
    composerWarning.classList.remove("show");
    composerRow.classList.remove("invalid");
    clearTimeout(warningTimer);
}

inputBox.addEventListener("input", hideWarning);

/* ---------- add task ---------- */
composer.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = inputBox.value.trim();

    if(text === ""){
        showWarning("Write a title before adding it to the list.");
        inputBox.focus();
        return;
    }

    if(text.length > MAX_TITLE_LENGTH){
        showWarning(`Keep the title under ${MAX_TITLE_LENGTH} characters (currently ${text.length}).`);
        inputBox.focus();
        return;
    }

    const strayStep = subtaskInput.value.trim();
    if(strayStep !== ""){
        showWarning(`You typed "${strayStep}" as a step but didn't press Enter — add it or clear it first.`);
        subtaskInput.focus();
        return;
    }

    const isDuplicate = tasks.some(t =>
        t.category === activeCategory &&
        !t.checked &&
        t.text.trim().toLowerCase() === text.toLowerCase()
    );
    if(isDuplicate){
        showWarning("That item is already on your list.");
        inputBox.focus();
        return;
    }

    hideWarning();

    const subtasks = pendingSubtasks.map(t => ({
        id: cryptoId(),
        text: t,
        checked: false
    }));

    tasks.unshift({
        id: cryptoId(),
        text,
        category: activeCategory,
        checked: false,
        subtasks
    });

    inputBox.value = "";
    pendingSubtasks = [];
    renderChips();
    save();
    render();
});

function cryptoId(){
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/* ---------- toggle / delete (event delegation) ---------- */
listContainer.addEventListener("click", (e) => {

    // remove a subtask
    const subRemove = e.target.closest(".sub-item .remove-btn");
    if(subRemove){
        const item = subRemove.closest(".list__item");
        const subEl = subRemove.closest(".sub-item");
        const taskId = item.dataset.id;
        const subId = subEl.dataset.subId;
        subEl.classList.add("removing");
        setTimeout(() => {
            const task = tasks.find(t => t.id === taskId);
            if(task){
                task.subtasks = task.subtasks.filter(s => s.id !== subId);
                save();
                render();
            }
        }, 190);
        return;
    }

    // toggle a subtask
    const subItem = e.target.closest(".sub-item");
    if(subItem){
        const item = subItem.closest(".list__item");
        const task = tasks.find(t => t.id === item.dataset.id);
        const sub = task && task.subtasks.find(s => s.id === subItem.dataset.subId);
        if(sub){
            sub.checked = !sub.checked;
            task.checked = task.subtasks.every(s => s.checked);
            save();
            render();
        }
        return;
    }

    // remove a main task
    const mainRemove = e.target.closest(".list__item > .list__main .remove-btn");
    if(mainRemove){
        const item = mainRemove.closest(".list__item");
        const taskId = item.dataset.id;
        item.classList.add("removing");
        setTimeout(() => {
            tasks = tasks.filter(t => t.id !== taskId);
            save();
            render();
        }, 200);
        return;
    }

    // toggle a main task
    const mainRow = e.target.closest(".list__main");
    if(mainRow){
        const item = mainRow.closest(".list__item");
        const task = tasks.find(t => t.id === item.dataset.id);
        if(task){
            task.checked = !task.checked;
            if(task.subtasks.length){
                task.subtasks.forEach(s => s.checked = task.checked);
            }
            save();
            render();
        }
    }
});

/* ---------- render ---------- */
function render(){
    listContainer.innerHTML = "";

    const visible = tasks.filter(t => activeFilter === "all" || t.category === activeFilter);

    visible.forEach((task, index) => {
        const li = document.createElement("li");
        li.className = "list__item";
        li.dataset.id = task.id;
        li.dataset.category = task.category;
        li.style.setProperty("--i", index);
        if(task.checked) li.classList.add("checked");

        const doneCount = task.subtasks.filter(s => s.checked).length;
        const progressHTML = task.subtasks.length
            ? `<span class="task-progress">${doneCount}/${task.subtasks.length}</span>`
            : "";

        li.innerHTML = `
            <div class="list__main">
                <span class="stamp">
                    <svg viewBox="0 0 24 24"><path d="M4 12l5 5L20 6"/></svg>
                </span>
                <span class="task-text"></span>
                ${progressHTML}
                <span class="task-tag">${CATEGORY_LABELS[task.category]}</span>
                <button type="button" class="remove-btn" aria-label="Delete todolist">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
                </button>
            </div>
        `;
        li.querySelector(".task-text").textContent = task.text;

        if(task.subtasks.length){
            const sublist = document.createElement("ul");
            sublist.className = "sublist";
            task.subtasks.forEach(sub => {
                const subLi = document.createElement("li");
                subLi.className = "sub-item" + (sub.checked ? " checked" : "");
                subLi.dataset.subId = sub.id;
                subLi.innerHTML = `
                    <span class="stamp">
                        <svg viewBox="0 0 24 24"><path d="M4 12l5 5L20 6"/></svg>
                    </span>
                    <span class="task-text"></span>
                    <button type="button" class="remove-btn" aria-label="Remove step">
                        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
                    </button>
                `;
                subLi.querySelector(".task-text").textContent = sub.text;
                sublist.appendChild(subLi);
            });
            li.appendChild(sublist);
        }

        listContainer.appendChild(li);
    });

    emptyState.classList.toggle("hidden", visible.length > 0);

    updateCounts();
    updateRemaining();
}

function updateCounts(){
    document.getElementById("count-all").textContent = tasks.length;
    document.getElementById("count-work").textContent = tasks.filter(t => t.category === "work").length;
    document.getElementById("count-personal").textContent = tasks.filter(t => t.category === "personal").length;
}

function updateRemaining(){
    const remaining = tasks.filter(t => !t.checked).length;
    if(tasks.length === 0){
        remainingLabel.textContent = "No todolists yet";
    }else if(remaining === 0){
        remainingLabel.textContent = "All todolists complete";
    }else{
        remainingLabel.textContent = `${remaining} of ${tasks.length} remaining`;
    }
}

/* ---------- persistence ---------- */
function save(){
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function load(){
    const raw = localStorage.getItem(STORAGE_KEY);
    if(raw){
        try{
            tasks = JSON.parse(raw);
            tasks.forEach(t => { if(!t.subtasks) t.subtasks = []; });
        }catch(err){
            tasks = [];
        }
    }
}

load();
render();
moveIndicator(tabsNav.querySelector('.tab[aria-selected="true"]'));