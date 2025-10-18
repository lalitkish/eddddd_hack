document.addEventListener('DOMContentLoaded', () => {

    // --- Connect to Socket.IO server ---
    const socket = io();
    
    // --- Get user data from browser storage ---
    const myUsername = localStorage.getItem('studySquadUsername') || 'Anonymous';
    const currentRoom = localStorage.getItem('studySquadSubject') || 'General';

    // --- Set Room Title ---
    const roomNameDisplay = document.getElementById('room-name-display');
    roomNameDisplay.textContent = `Subject Hub: ${currentRoom}`;

    // --- Join the room automatically ---
    socket.emit('join', { 'username': myUsername, 'room': currentRoom });

    // --- Tab Switching Logic ---
    const tabLinks = document.querySelectorAll('.tab-link');
    const tabContents = document.querySelectorAll('.tab-content');

    tabLinks.forEach(link => {
        link.addEventListener('click', () => {
            const tabId = link.dataset.tab;
            const targetTab = document.getElementById(tabId);
            tabLinks.forEach(l => l.classList.remove('active'));
            tabContents.forEach(t => t.classList.remove('active'));
            link.classList.add('active');
            targetTab.classList.add('active');
        });
    });

    // --- === Tab 1: Study Group (Chat) === ---
    const leaderboardList = document.getElementById('leaderboard-list');
    const messages = document.getElementById('messages');
    const messageInput = document.getElementById('message-input');
    const sendButton = document.getElementById('send-button');
    const voiceButton = document.getElementById('voice-btn'); // NEW

    // Send chat message
    const sendMessage = () => {
        const messageText = messageInput.value.trim();
        if (messageText) {
            socket.emit('send_message', {
                'username': myUsername, 'room': currentRoom, 'text': messageText
            });
            messageInput.value = '';
        }
    };
    sendButton.addEventListener('click', sendMessage);
    messageInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') sendMessage();
    });

    // Receive chat message
    socket.on('receive_message', (data) => {
        const msgDiv = document.createElement('div');
        msgDiv.classList.add('message');
        const userSpan = document.createElement('span');
        userSpan.classList.add('user', `user-${data.user.replace(/\s+/g, '-')}`);
        userSpan.textContent = `${data.user}:`;
        const textSpan = document.createElement('span');
        textSpan.classList.add('text');
        textSpan.textContent = data.text;
        msgDiv.appendChild(userSpan);
        msgDiv.appendChild(textSpan);
        messages.appendChild(msgDiv);
        messages.scrollTop = messages.scrollHeight; // Auto-scroll
    });

    // Update leaderboard
    socket.on('update_leaderboard', (scores) => {
        leaderboardList.innerHTML = '';
        const sortedScores = Object.entries(scores).sort((a, b) => b[1] - a[1]);
        for (const [user, score] of sortedScores) {
            const li = document.createElement('li');
            li.textContent = `${user}: ${score} points`;
            leaderboardList.appendChild(li);
        }
    });
    
    // --- NEW: Voice Recognition Logic ---
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.lang = 'en-US';
        recognition.interimResults = false;

        voiceButton.addEventListener('click', () => {
            try {
                recognition.start();
                voiceButton.classList.add('listening');
            } catch (e) {
                console.error("Speech recognition error:", e);
                alert("Speech recognition is already active.");
            }
        });

        recognition.onresult = (event) => {
            const transcript = event.results[0][0].transcript;
            messageInput.value = transcript;
            // Optionally, send immediately:
            // sendMessage();
        };

        recognition.onspeechend = () => {
            recognition.stop();
        };

        recognition.onend = () => {
            voiceButton.classList.remove('listening');
        };

        recognition.onerror = (event) => {
            console.error("Speech recognition error:", event.error);
            voiceButton.classList.remove('listening');
        };

    } else {
        // If browser doesn't support it, hide the button
        voiceButton.style.display = 'none';
        messageInput.placeholder = "Type a message or command...";
    }


    // --- === Tab 2: Homework Helper === ---
    const helperPrompt = document.getElementById('helper-prompt');
    const helperSubmitBtn = document.getElementById('helper-submit-btn');
    const helperResponse = document.getElementById('helper-response').querySelector('.ai-response-content');
    helperSubmitBtn.addEventListener('click', () => {
        const prompt = helperPrompt.value.trim();
        if (prompt) {
            helperResponse.textContent = 'Asking the AI... please wait...';
            socket.emit('get_homework_help', { 'prompt': prompt });
        }
    });
    socket.on('homework_response', (data) => {
        helperResponse.textContent = data.text;
    });

    // --- === Tab 3: Course Plan === ---
    const planLevel = document.getElementById('plan-level');
    const planTopic = document.getElementById('plan-topic');
    const planSubmitBtn = document.getElementById('plan-submit-btn');
    const planResponse = document.getElementById('plan-response').querySelector('.ai-response-content');
    planSubmitBtn.addEventListener('click', () => {
        const level = planLevel.value;
        const topic = planTopic.value.trim() || currentRoom; // Default to room topic
        if (topic) {
            planResponse.textContent = 'Generating your custom course plan... please wait...';
            socket.emit('get_course_plan', { 'level': level, 'topic': topic });
        }
    });
    socket.on('course_plan_response', (data) => {
        planResponse.textContent = data.text;
    });

    // --- === Tab 4: Quiz Center === ---
    const quizTopic = document.getElementById('quiz-topic');
    const quizSubmitBtn = document.getElementById('quiz-submit-btn');
    const quizStatus = document.getElementById('quiz-status-message');
    quizSubmitBtn.addEventListener('click', () => {
        const topic = quizTopic.value.trim() || currentRoom; // Default to room topic
        if (topic) {
            quizStatus.textContent = 'Generating quiz...';
            socket.emit('start_quiz', { 'topic': topic, 'room': currentRoom });
        }
    });
    socket.on('quiz_started', (data) => {
        quizStatus.textContent = data.message;
        setTimeout(() => { quizStatus.textContent = ''; }, 3000);
    });

    // --- === Tab 5: Career Explorer === ---
    const careerBtn = document.getElementById('career-submit-btn');
    const careerResponse = document.getElementById('career-response').querySelector('.ai-response-content');
    document.getElementById('career-topic').textContent = currentRoom; // Set topic name
    careerBtn.addEventListener('click', () => {
        careerResponse.textContent = 'Generating career report... please wait...';
        socket.emit('get_career_info', { 'topic': currentRoom });
    });
    socket.on('career_info_response', (data) => {
        careerResponse.textContent = data.text;
    });
    
    // --- === Accessibility Logic === ---
    const accBtn = document.getElementById('acc-btn');
    const accMenu = document.getElementById('acc-menu');
    const contrastToggle = document.getElementById('high-contrast-toggle');
    const fontToggle = document.getElementById('dyslexia-font-toggle');
    const fontDecrease = document.getElementById('font-decrease');
    const fontReset = document.getElementById('font-reset');
    const fontIncrease = document.getElementById('font-increase');
    const body = document.body;

    // Toggle menu
    accBtn.addEventListener('click', () => {
        accMenu.classList.toggle('active');
    });

    // High Contrast
    contrastToggle.addEventListener('change', () => {
        body.classList.toggle('high-contrast-mode');
    });

    // Dyslexia Font
    fontToggle.addEventListener('change', () => {
        body.classList.toggle('dyslexia-font-mode');
    });

    // Font Size
    function updateFontButtons(size) {
        fontDecrease.classList.remove('active');
        fontReset.classList.remove('active');
        fontIncrease.classList.remove('active');
        if (size === 'small') fontDecrease.classList.add('active');
        else if (size === 'large') fontIncrease.classList.add('active');
        else fontReset.classList.add('active');
    }

    fontDecrease.addEventListener('click', () => {
        body.classList.remove('font-large'); body.classList.add('font-small');
        updateFontButtons('small');
    });
    fontReset.addEventListener('click', () => {
        body.classList.remove('font-large', 'font-small');
        updateFontButtons('reset');
    });
    fontIncrease.addEventListener('click', () => {
        body.classList.remove('font-small'); body.classList.add('font-large');
        updateFontButtons('large');
    });

    // --- === Text-to-Speech (TTS) Logic === ---
    const synth = window.speechSynthesis;

    // Use event delegation for all "read aloud" buttons
    document.body.addEventListener('click', (e) => {
        const readBtn = e.target.closest('.read-aloud-btn');
        if (readBtn) {
            // Find the text content in the sibling div
            const content = readBtn.nextElementSibling.textContent;
            if (synth.speaking) {
                synth.cancel(); // Stop any current speech
            }
            if (content && content.trim() && !content.includes('...')) {
                const utterance = new SpeechSynthesisUtterance(content);
                synth.speak(utterance);
            }
        }
    });
});