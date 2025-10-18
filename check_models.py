import google.generativeai as genai
import os
from dotenv import load_dotenv

# Load your API key from .env
load_dotenv()
genai.configure(api_key=os.getenv("GEMINI_API_KEY"))

print("--- Available Models ---")

try:
    for model in genai.list_models():
        # We only care about models that can 'generateContent'
        if 'generateContent' in model.supported_generation_methods:
            print(model.name)
            
except Exception as e:
    print(f"An error occurred: {e}")
    print("Please double-check your API key in the .env file.")

print("--------------------------")