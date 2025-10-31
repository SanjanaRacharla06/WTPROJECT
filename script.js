// Wait for the DOM to be fully loaded
document.addEventListener('DOMContentLoaded', () => {

    // Check if user is logged in
    const currentUser = localStorage.getItem('studyMateUser');
    if (!currentUser) {
        // Redirect to login if not authenticated
        window.location.href = 'login.html';
        return;
    }

    // --- SELECTORS ---
    const themeSwitcher = document.getElementById('theme-switcher');
    const continuousModeBtn = document.getElementById('continuous-mode-btn'); // <-- NEW SELECTOR
    
    // Subjects
    const newSubjectInput = document.getElementById('new-subject-input');
    const addSubjectBtn = document.getElementById('add-subject-btn');
    const subjectList = document.getElementById('subject-list');

    // Tasks
    const newTaskInput = document.getElementById('new-task-input');
    const addTaskBtn = document.getElementById('add-task-btn');
    const taskList = document.getElementById('task-list');
    const doneList = document.getElementById('done-list');
    const selectedSubjectName = document.getElementById('selected-subject-name');

    // Timer
    const timerContainer = document.getElementById('timer-container');
    const timerText = document.getElementById('timer-text');
    const startTimerBtn = document.getElementById('start-timer');
    const pauseTimerBtn = document.getElementById('pause-timer');
    const resetTimerBtn = document.getElementById('reset-timer');

    // SVG Timer Elements
    const progressCircleBg = document.querySelector('.progress-ring-circle.bg');
    const progressCircleBreak = document.querySelector('.progress-ring-circle.break');
    const progressCircleCurrent = document.querySelector('.progress-ring-circle.current');
    const progressCirclePassed = document.querySelector('.progress-ring-circle.passed');
    
    // Only calculate radius if elements exist
    let radius = 0;
    let circumference = 0;
    if (progressCircleBg && progressCircleBg.r) {
        radius = progressCircleBg.r.baseVal.value;
        circumference = radius * 2 * Math.PI;
    }

    // Stats
    const streakCount = document.getElementById('streak-count');
    const pointsCount = document.getElementById('points-count');
    const badgesList = document.getElementById('badges-list');

    // Quote
    const quoteText = document.getElementById('quote-text');
    const quoteAuthor = document.getElementById('quote-author');

    // --- STATE MANAGEMENT ---
    let db = {
        subjects: [],
        tasks: [],
        userStats: {
            points: 0,
            streak: 0,
            badges: [], 
            lastStudyDay: null 
        },
        settings: {
            theme: 'light',
            continuousMode: false // <-- NEW SETTING
        }
    };

    let activeSubjectId = null;

    // --- TIMER STATE ---
    const WORK_DURATION_SECONDS = 25 * 60; 
    const BREAK_DURATION_SECONDS = 5 * 60;
    const TOTAL_POMODORO_CYCLE_SECONDS = WORK_DURATION_SECONDS + BREAK_DURATION_SECONDS;
    
    let timerInterval = null; 
    let timeLeft = WORK_DURATION_SECONDS;
    let timePassedInCycle = 0; 
    let isTimerRunning = false;
    let currentMode = 'work'; 
    
    const alarmSound = new Audio('alarm.mp3'); 

    // --- GAMIFICATION DEFINITIONS ---
    const BADGE_DEFINITIONS = {
        'newbie': { icon: '🌱', name: 'Newbie', description: 'Earn your first 10 points.' },
        'apprentice': { icon: '🧑‍🎓', name: 'Apprentice', description: 'Earn 100 points.' },
        'scholar': { icon: '📚', name: 'Scholar', description: 'Earn 500 points.' },
        'master': { icon: '👑', name: 'Master', description: 'Earn 1000 points.' },
        'task_starter': { icon: '✅', name: 'Task Starter', description: 'Complete your first task.' },
        'task_crusher': { icon: '💥', name: 'Task Crusher', description: 'Complete 25 tasks.' },
    };


    // --- HELPER FUNCTIONS ---
    function generateId() {
        return Date.now().toString(36) + Math.random().toString(36).substring(2);
    }

    function getCurrentUserEmail() {
        const user = JSON.parse(localStorage.getItem('studyMateUser') || '{}');
        return user.email || null;
    }

    function saveData() {
        const userEmail = getCurrentUserEmail();
        if (!userEmail) {
            console.error('No user logged in');
            return;
        }
        // Save data with user-specific key
        localStorage.setItem(`studyMateDB_${userEmail}`, JSON.stringify(db));
    }

    function loadData() {
        const userEmail = getCurrentUserEmail();
        if (!userEmail) {
            console.error('No user logged in');
            return;
        }
        // Load data with user-specific key
        const savedDB = localStorage.getItem(`studyMateDB_${userEmail}`);
        if (savedDB) {
            db = JSON.parse(savedDB);
            
            if (!db.userStats) db.userStats = { points: 0, streak: 0, badges: [], lastStudyDay: null };
            if (!db.userStats.lastStudyDay) db.userStats.lastStudyDay = null;
            if (!db.userStats.badges) db.userStats.badges = [];
            if (!db.settings) db.settings = { theme: 'light', continuousMode: false };
            if (db.settings.continuousMode === undefined) { // <-- Safety check
                db.settings.continuousMode = false;
            }
        }
    }

    function getTodayDate() {
        const today = new Date();
        const yyyy = today.getFullYear();
        const mm = String(today.getMonth() + 1).padStart(2, '0');
        const dd = String(today.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
    }

    function render() {
        renderSubjects();
        renderTasks();
        renderStats();
    }
    
    // --- RENDER FUNCTIONS ---
    function renderStats() {
        pointsCount.textContent = db.userStats.points;
        streakCount.textContent = `${db.userStats.streak} ${db.userStats.streak === 1 ? 'day' : 'days'}`;
        badgesList.innerHTML = ''; 
        db.userStats.badges.forEach(badgeId => {
            const badge = BADGE_DEFINITIONS[badgeId];
            if (badge) {
                const badgeEl = document.createElement('span');
                badgeEl.classList.add('badge');
                badgeEl.textContent = badge.icon;
                badgeEl.setAttribute('data-tooltip', `${badge.name}: ${badge.description}`);
                badgesList.appendChild(badgeEl);
            }
        });
    }

    function renderSubjects() {
        subjectList.innerHTML = '';
        db.subjects.forEach(subject => {
            const li = document.createElement('li');
            li.setAttribute('data-id', subject.id);
            li.textContent = subject.name;
            if (subject.id === activeSubjectId) {
                li.classList.add('active');
            }
            const deleteBtn = document.createElement('button');
            deleteBtn.textContent = 'Delete';
            deleteBtn.classList.add('delete-btn');
            deleteBtn.setAttribute('data-id', subject.id);
            li.appendChild(deleteBtn);
            subjectList.appendChild(li);
        });
    }

    function renderTasks() {
        taskList.innerHTML = '';
        doneList.innerHTML = '';
        if (!activeSubjectId) {
            selectedSubjectName.textContent = '...';
            return;
        }
        const activeSubject = db.subjects.find(s => s.id === activeSubjectId);
        selectedSubjectName.textContent = activeSubject ? activeSubject.name : '...';
        const tasksForSubject = db.tasks.filter(task => task.subjectId === activeSubjectId);

        tasksForSubject.forEach(task => {
            const li = document.createElement('li');
            li.textContent = task.text;
            li.setAttribute('data-id', task.id);
            const deleteBtn = document.createElement('button');
            deleteBtn.textContent = 'Delete';
            deleteBtn.classList.add('delete-btn');
            
            if (task.done) {
                const uncompleteBtn = document.createElement('button');
                uncompleteBtn.textContent = 'Undo';
                uncompleteBtn.classList.add('uncomplete-btn');
                li.prepend(uncompleteBtn);
                li.appendChild(deleteBtn);
                doneList.appendChild(li);
            } else {
                const completeBtn = document.createElement('button');
                completeBtn.textContent = 'Done';
                completeBtn.classList.add('complete-btn');
                li.prepend(completeBtn);
                li.appendChild(deleteBtn);
                taskList.appendChild(li);
            }
        });
    }

    // --- LOGIC FUNCTIONS (Subjects & Tasks) ---
    function addSubject() {
        const name = newSubjectInput.value.trim();
        if (name) {
            const newSubject = { id: generateId(), name: name };
            db.subjects.push(newSubject);
            saveData();
            if (!activeSubjectId) {
                selectSubject(newSubject.id);
            }
            renderSubjects();
            newSubjectInput.value = '';
        }
    }

    function selectSubject(subjectId) {
        activeSubjectId = subjectId;
        render();
    }

    function deleteSubject(subjectId) {
        if (!confirm('Are you sure you want to delete this subject and all its tasks?')) {
            return;
        }
        db.subjects = db.subjects.filter(s => s.id !== subjectId);
        db.tasks = db.tasks.filter(t => t.subjectId !== subjectId);
        if (activeSubjectId === subjectId) {
            activeSubjectId = db.subjects.length > 0 ? db.subjects[0].id : null;
        }
        saveData();
        render();
    }

    function addTask() {
        const text = newTaskInput.value.trim();
        if (text && activeSubjectId) {
            const newTask = { id: generateId(), subjectId: activeSubjectId, text: text, done: false };
            db.tasks.push(newTask);
            saveData();
            renderTasks();
            newTaskInput.value = '';
        } else if (!activeSubjectId) {
            alert('Please select a subject first!');
        }
    }

    function toggleTask(taskId) {
        const task = db.tasks.find(t => t.id === taskId);
        if (task) {
            task.done = !task.done;
            if (task.done) {
                addPoints(5);
            }
            saveData();
            renderTasks();
            renderStats(); 
        }
    }

    function deleteTask(taskId) {
        db.tasks = db.tasks.filter(t => t.id !== taskId);
        saveData();
        renderTasks();
    }

    // --- LOGIC FUNCTIONS (GAMIFICATION) ---
    function checkBadges() {
        const userPoints = db.userStats.points;
        const tasksDone = db.tasks.filter(t => t.done).length;
        let newBadgeEarned = false;

        const badgesToMet = [
            { id: 'newbie', condition: userPoints >= 10 },
            { id: 'apprentice', condition: userPoints >= 100 },
            { id: 'scholar', condition: userPoints >= 500 },
            { id: 'master', condition: userPoints >= 1000 },
            { id: 'task_starter', condition: tasksDone >= 1 },
            { id: 'task_crusher', condition: tasksDone >= 25 },
        ];

        badgesToMet.forEach(badge => {
            if (badge.condition && !db.userStats.badges.includes(badge.id)) {
                db.userStats.badges.push(badge.id);
                newBadgeEarned = true;
            }
        });

        if (newBadgeEarned) {
            alert('You earned a new badge! Check your progress.');
            renderStats();
        }
    }

    function addPoints(amount) {
        db.userStats.points += amount;
        console.log(`Awarded ${amount} points. Total: ${db.userStats.points}`);
        checkBadges(); 
        saveData();
    }

    function checkStreak() {
        const today = getTodayDate();
        const lastStudy = db.userStats.lastStudyDay;

        if (lastStudy === today) {
            return;
        }

        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const yyyy = yesterday.getFullYear();
        const mm = String(yesterday.getMonth() + 1).padStart(2, '0');
        const dd = String(yesterday.getDate()).padStart(2, '0');
        const yesterdayStr = `${yyyy}-${mm}-${dd}`;

        if (lastStudy === yesterdayStr) {
            db.userStats.streak++;
            alert(`Nice! You're on a ${db.userStats.streak}-day streak!`);
        } else {
            db.userStats.streak = 1;
        }
        db.userStats.lastStudyDay = today;
        saveData();
        renderStats();
    }


    // --- LOGIC FUNCTIONS (TIMER) ---

    function updateTimerDisplay() {
        // 1. Update Text
        const minutes = Math.floor(timeLeft / 60);
        const seconds = timeLeft % 60;
        if (timerText) {
            timerText.textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
        }

        // Only update SVG circles if they exist
        if (!progressCircleCurrent || !progressCirclePassed || circumference === 0) {
            return;
        }

        // 2. Update 'current' ring (blue or break-green)
        const totalTimeForMode = currentMode === 'work' ? WORK_DURATION_SECONDS : BREAK_DURATION_SECONDS;
        const progress = timeLeft / totalTimeForMode;
        const offsetValue = circumference * (1 - progress);
        
        progressCircleCurrent.style.strokeDasharray = `${circumference} ${circumference}`;
        progressCircleCurrent.style.strokeDashoffset = offsetValue;

        // 3. Update 'passed' ring (the independent green one)
        if (!isTimerRunning && timeLeft === WORK_DURATION_SECONDS) {
             timePassedInCycle = 0; // Reset logic
        }

        const totalCycleProgress = timePassedInCycle / TOTAL_POMODORO_CYCLE_SECONDS;
        const passedDashLength = circumference * totalCycleProgress;
        
        progressCirclePassed.style.strokeDasharray = `${passedDashLength} ${circumference - passedDashLength}`;
        progressCirclePassed.style.strokeDashoffset = 0; 

        progressCirclePassed.style.visibility = (passedDashLength > 0) ? 'visible' : 'hidden';
    }


    function updateTimerButtons() {
        if (!startTimerBtn || !pauseTimerBtn || !resetTimerBtn) {
            return;
        }
        
        if (isTimerRunning) {
            startTimerBtn.classList.remove('visible');
            pauseTimerBtn.classList.add('visible');
            resetTimerBtn.classList.add('visible');
        } else {
            startTimerBtn.classList.add('visible');
            pauseTimerBtn.classList.remove('visible');
            if (timeLeft < (currentMode === 'work' ? WORK_DURATION_SECONDS : BREAK_DURATION_SECONDS)) {
                resetTimerBtn.classList.add('visible');
            } else {
                resetTimerBtn.classList.remove('visible');
            }
        }
    }

    function timerTick() {
        timeLeft--;
        if (isTimerRunning) { 
            timePassedInCycle++;
        }
        updateTimerDisplay();

        if (timeLeft < 0) {
            clearInterval(timerInterval);
            isTimerRunning = false;
            alarmSound.play();
            
            if (currentMode === 'work') {
                addPoints(10); 
                checkStreak();
            }
            
            switchMode();
        }
    }

    function switchMode() {
        if (currentMode === 'work') {
            currentMode = 'break';
            timeLeft = BREAK_DURATION_SECONDS;
            timerContainer.classList.remove('work-mode');
            timerContainer.classList.add('break-mode');
            alert('Great job! Time for a 5-minute break.');
        } else {
            currentMode = 'work';
            timeLeft = WORK_DURATION_SECONDS;
            timerContainer.classList.remove('break-mode');
            timerContainer.classList.add('work-mode');
            alert('Break is over. Time to focus!');
            timePassedInCycle = 0; // Reset for the new 30-min cycle
        }
        updateTimerDisplay();
        updateTimerButtons();

        // --- THIS IS THE CORE CHANGE ---
        if (db.settings.continuousMode) {
            startTimer(); // Automatically start the next session
        }
    }

    function startTimer() {
        if (isTimerRunning) return; 
        isTimerRunning = true;
        if (timePassedInCycle === 0) { 
            timePassedInCycle = 1; 
        } 
        timerInterval = setInterval(timerTick, 1000); 
        updateTimerButtons();
        updateTimerDisplay();
    }

    function pauseTimer() {
        if (!isTimerRunning) return; 
        isTimerRunning = false;
        clearInterval(timerInterval); 
        updateTimerButtons();
    }

    function resetTimer() {
        clearInterval(timerInterval);
        isTimerRunning = false;
        currentMode = 'work'; // Always reset to work mode
        timeLeft = WORK_DURATION_SECONDS;
        timePassedInCycle = 0; // Reset passed time
        timerContainer.classList.remove('break-mode'); // Ensure visual reset
        timerContainer.classList.add('work-mode');
        updateTimerDisplay();
        updateTimerButtons();
    }
    
    // --- LOGIC FUNCTIONS (QUOTE) ---
    async function fetchQuote() {
        quoteText.textContent = 'Loading quote...';
        quoteAuthor.textContent = '';
        try {
            const response = await fetch(`https://api.quotable.io/random?_=${Date.now()}`);
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            const data = await response.json();
            quoteText.textContent = `"${data.content}"`;
            quoteAuthor.textContent = `— ${data.author}`;

        } catch (error) {
            console.error('Error fetching quote:', error);
            quoteText.textContent = '"The best way to get started is to quit talking and begin doing."';
            quoteAuthor.textContent = '— Walt Disney';
        }
    }

    // --- LOGIC FUNCTIONS (THEME & SETTINGS) ---
    
    function setTheme(theme) {
        document.body.setAttribute('data-theme', theme);
        db.settings.theme = theme;
        saveData();

        themeSwitcher.textContent = theme === 'light' ? 'Dark Theme' : 'Light Theme';
    }

    // --- NEW FUNCTION ---
    /**
     * Updates the continuous mode button text and style
     */
    function renderContinuousModeBtn() {
        if (db.settings.continuousMode) {
            continuousModeBtn.textContent = 'Continuous: On';
            continuousModeBtn.classList.add('active');
        } else {
            continuousModeBtn.textContent = 'Continuous: Off';
            continuousModeBtn.classList.remove('active');
        }
    }


    // --- EVENT LISTENERS ---
    themeSwitcher.addEventListener('click', () => {
        const newTheme = db.settings.theme === 'light' ? 'dark' : 'light';
        setTheme(newTheme);
    });

    // --- NEW LISTENER ---
    continuousModeBtn.addEventListener('click', () => {
        db.settings.continuousMode = !db.settings.continuousMode; // Toggle the setting
        saveData(); // Save it
        renderContinuousModeBtn(); // Update the button
    });


    // (All other listeners remain the same)
    addSubjectBtn.addEventListener('click', addSubject);
    newSubjectInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') addSubject();
    });
    addTaskBtn.addEventListener('click', addTask);
    newTaskInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') addTask();
    });

    subjectList.addEventListener('click', (e) => {
        const target = e.target;
        if (target.tagName === 'LI') {
            selectSubject(target.getAttribute('data-id'));
        }
        if (target.classList.contains('delete-btn')) {
            deleteSubject(target.closest('li').getAttribute('data-id'));
        }
    });

    taskList.addEventListener('click', (e) => {
        const target = e.target;
        const taskId = target.closest('li').getAttribute('data-id');
        if (target.classList.contains('complete-btn')) {
            toggleTask(taskId);
        }
        if (target.classList.contains('delete-btn')) {
            deleteTask(taskId);
        }
    });

    doneList.addEventListener('click', (e) => {
        const target = e.target;
        const taskId = target.closest('li').getAttribute('data-id');
        if (target.classList.contains('uncomplete-btn')) {
            toggleTask(taskId);
        }
        if (target.classList.contains('delete-btn')) {
            deleteTask(taskId);
        }
    });

    if (startTimerBtn) startTimerBtn.addEventListener('click', startTimer);
    if (pauseTimerBtn) pauseTimerBtn.addEventListener('click', pauseTimer);
    if (resetTimerBtn) resetTimerBtn.addEventListener('click', resetTimer);


    // --- APP INITIALIZATION ---

    function init() {
        console.log('App initialized.');
        loadData();
        
        if (!activeSubjectId && db.subjects.length > 0) {
            activeSubjectId = db.subjects[0].id;
        }
        
        checkStreak(); 
        render(); 
        
        // Initialize SVG circle properties (only if elements exist)
        if (progressCircleBg && progressCircleCurrent && progressCircleBreak && circumference > 0) {
            progressCircleBg.style.strokeDasharray = `${circumference} ${circumference}`;
            progressCircleBg.style.strokeDashoffset = 0; 
            
            progressCircleCurrent.style.strokeDasharray = `${circumference} ${circumference}`;

            // Set up the static 'break' segment
            const breakRatio = BREAK_DURATION_SECONDS / TOTAL_POMODORO_CYCLE_SECONDS;
            const breakDashLength = circumference * breakRatio;
            const workRatio = WORK_DURATION_SECONDS / TOTAL_POMODORO_CYCLE_SECONDS;
            const workDashLength = circumference * workRatio;

            progressCircleBreak.style.strokeDasharray = `${breakDashLength} ${circumference - breakDashLength}`;
            progressCircleBreak.style.strokeDashoffset = -workDashLength;
        }

        // Set up the 'passed' circle (starts empty)
        progressCirclePassed.style.strokeDasharray = `0 ${circumference}`;
        progressCirclePassed.style.strokeDashoffset = 0;

        updateTimerDisplay(); 
        updateTimerButtons();
        
        fetchQuote(); 

        setTheme(db.settings.theme); 
        renderContinuousModeBtn(); // <-- NEW: Set button on load
    }

    init(); // Run the app
});