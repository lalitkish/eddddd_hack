import os
import google.generativeai as genai
from flask import Flask, render_template, request
from flask_socketio import SocketIO, join_room, leave_room, emit
from dotenv import load_dotenv

# --- Configuration ---
load_dotenv()
genai.configure(api_key=os.getenv("GEMINI_API_KEY"))

app = Flask(__name__)
# A secret key is needed for SocketIO sessions
app.config['SECRET_KEY'] = 'your-super-secret-key-for-hackathon!' 
socketio = SocketIO(app)

# --- AI Model Setup ---
generation_config = {
    "temperature": 1,
    "top_p": 0.95,
    "top_k": 64,
    "max_output_tokens": 8192,
}
safety_settings = [
    {"category": "HARM_CATEGORY_HARASSMENT", "threshold": "BLOCK_MEDIUM_AND_ABOVE"},
    {"category": "HARM_CATEGORY_HATE_SPEECH", "threshold": "BLOCK_MEDIUM_AND_ABOVE"},
    {"category": "HARM_CATEGORY_SEXUALLY_EXPLICIT", "threshold": "BLOCK_MEDIUM_AND_ABOVE"},
    {"category": "HARM_CATEGORY_DANGEROUS_CONTENT", "threshold": "BLOCK_MEDIUM_AND_ABOVE"},
]
ai_model = genai.GenerativeModel(
    # Using the model name we found
    model_name="models/gemini-2.5-flash", 
    generation_config=generation_config,
    safety_settings=safety_settings,
)

# --- In-Memory Hackathon Database ---
room_data = {}

def get_room(room_name):
    """Helper to create a room entry if it doesn't exist."""
    if room_name not in room_data:
        room_data[room_name] = {
            'scores': {},
            'current_answer': None
        }
    return room_data[room_name]

def update_scores(room_name, username):
    """Update score and emit to all."""
    room = get_room(room_name)
    room['scores'][username] = room['scores'].get(username, 0) + 1
    room['current_answer'] = None  # Reset answer
    socketio.emit('update_leaderboard', room['scores'], room=room_name)

# --- AI Helper Functions ---
def ask_ai_helper(user_prompt):
    """Homework Helper AI"""
    try:
        prompt = f"You are an expert tutor. Explain this concept step-by-step in a clear, encouraging way: {user_prompt}"
        response = ai_model.generate_content(prompt)
        return response.text
    except Exception as e:
        print(f"AI Helper Error: {e}")
        return f"Sorry, I had trouble contacting the AI. Error: {e}"

def ask_ai_quiz(topic):
    """Quiz App AI"""
    try:
        quiz_prompt = f"""
        Generate ONE simple multiple-choice question about: {topic}
        Provide 4 options (A, B, C, D).
        IMPORTANT: After the question, provide the correct answer on a new line 
        in this EXACT format:
        ||ANSWER: [Correct Letter]
        """
        response = ai_model.generate_content(quiz_prompt)
        full_text = response.text
        
        if "||ANSWER:" in full_text:
            parts = full_text.split("||ANSWER:")
            question_text = parts[0].strip()
            answer_text = parts[1].strip().upper()
            return question_text, answer_text
        else:
            return "Sorry, AI format error. Try another topic!", None
    except Exception as e:
        print(f"AI Quiz Error: {e}")
        return f"Sorry, I had trouble contacting the AI. Error: {e}", None

def ask_ai_course_plan(level, topic):
    """AI Helper for Course Material"""
    try:
        prompt = f"""
        Create a course plan for a student who wants to learn about: {topic}
        The student's desired level is: {level}
        
        Provide a structured learning plan. Include:
        1. Key concepts to master.
        2. Suggested online resources (articles, websites).
        3. Links to 2-3 high-quality, educational YouTube videos.
        
        Format the response clearly with sections.
        """
        response = ai_model.generate_content(prompt)
        return response.text
    except Exception as e:
        print(f"AI Course Plan Error: {e}")
        return f"Sorry, I had trouble generating a course plan. Error: {e}"

def ask_ai_careers(topic):
    """AI Helper for Career Options"""
    try:
        prompt = f"""
        Act as a career counselor. A student is studying {topic}.
        Provide 3 potential career paths related to this subject.
        For each career:
        1.  **Job Title:** (e.g., Astrophysicist)
        2.  **What they do:** (A brief description)
        3.  **Required Skills:** (List 3-4 key skills)
        4.  **Mentor Connect (Concept):** (Explain what a mentor in this field would help with)
        
        Format this clearly.
        """
        response = ai_model.generate_content(prompt)
        return response.text
    except Exception as e:
        print(f"AI Career Error: {e}")
        return f"Sorry, I had trouble generating career paths. Error: {e}"


# --- Flask Routes ---
@app.route('/')
def login():
    return render_template('login.html')

@app.route('/subjects')
def subjects():
    return render_template('subjects.html')

# --- NEW PLANNER ROUTE ---
@app.route('/planner')
def planner():
    return render_template('planner.html')
# --- END NEW ROUTE ---

@app.route('/room')
def room():
    return render_template('room.html')


# --- Socket.IO Event Handlers ---
@socketio.on('join')
def on_join(data):
    username = data['username']
    room_name = data['room']
    join_room(room_name)
    room = get_room(room_name)
    if username not in room['scores']:
        room['scores'][username] = 0
    join_message = {"user": "System", "text": f"{username} has entered the chat."}
    emit('receive_message', join_message, room=room_name)
    emit('update_leaderboard', room['scores'], room=room_name)

@socketio.on('send_message')
def on_send_message(data):
    username = data['username']
    room_name = data['room']
    message_text = data['text']
    room = get_room(room_name)
    
    if room['current_answer'] and message_text.strip().upper() == room['current_answer']:
        update_scores(room_name, username)
        win_message = {"user": "Quiz Bot", "text": f"🎉 {username} got the right answer! +1 point! 🎉"}
        emit('receive_message', win_message, room=room_name)
    else:
        chat_message = {"user": username, "text": message_text}
        emit('receive_message', chat_message, room=room_name)

# --- Socket Handlers for Tabs ---

@socketio.on('get_homework_help')
def on_homework_help(data):
    prompt = data['prompt']
    ai_response = ask_ai_helper(prompt)
    emit('homework_response', {'text': ai_response})

@socketio.on('get_course_plan')
def on_course_plan(data):
    level = data['level']
    topic = data['topic']
    ai_response = ask_ai_course_plan(level, topic)
    emit('course_plan_response', {'text': ai_response})

@socketio.on('start_quiz')
def on_start_quiz(data):
    topic = data['topic']
    room_name = data['room']
    question_text, answer_text = ask_ai_quiz(topic)
    
    if answer_text:
        room = get_room(room_name)
        room['current_answer'] = answer_text
        bot_message = {"user": "Quiz Bot", "text": question_text}
        socketio.emit('receive_message', bot_message, room=room_name)
        emit('quiz_started', {'message': 'Quiz has been posted in the Study Group chat!'})
    else:
        emit('quiz_started', {'message': question_text}) # Error message

@socketio.on('get_career_info')
def on_career_info(data):
    topic = data['topic']
    ai_response = ask_ai_careers(topic)
    emit('career_info_response', {'text': ai_response})

# --- Main Entry Point ---
if __name__ == '__main__':
    print("Starting Flask server...")
    socketio.run(app, debug=True, allow_unsafe_werkzeug=True)