<div align="center">
  <h1>Meshy 3D Model Scraper & Downloader 🚀</h1>
  <p>An advanced, full-stack web application designed to scrape, extract, and dynamically convert 3D models from Meshy workspaces.</p>

  <img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React" />
  <img src="https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python" />
  <img src="https://img.shields.io/badge/Flask-000000?style=for-the-badge&logo=flask&logoColor=white" alt="Flask" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Playwright-45ba4b?style=for-the-badge&logo=Playwright&logoColor=white" alt="Playwright" />
</div>

<hr/>

## 🌟 Key Features

* **Advanced Web Scraping**: Utilizes headless Chromium (via Playwright) to bypass authentication, navigate workspaces, and intercept native 3D model asset API handshakes.
* **Comprehensive Multi-Format Support**: Automatically intercepts, downloads, and locally compiles 3D models into 8 distinct formats:
  * `.glb` (Native WebGL)
  * `.fbx` (Standard 3D Exchange)
  * `.obj` (Wavefront 3D Object)
  * `.stl` (Stereolithography/3D Printing)
  * `.usdz` (Universal Scene Description)
  * `.blend` (Blender Project)
  * `.3mf` (3D Manufacturing Format)
  * `.dxf` (Drawing Exchange Format)
* **On-the-Fly Synchronous Compilation**: Instantly decompiles and converts cached `.glb` files into `.obj` and `.stl` formats completely offline without waiting on third-party servers.
* **Dynamic Format Polling**: The React frontend actively polls the backend (`/api/check_formats`) every few seconds to reflect real-time format availability without requiring manual page reloads.
* **Premium UI/UX**: Built with React and Tailwind CSS featuring a stunning, glowing purple aesthetic, dynamic terminal-style loading simulations, and interactive format availability badges.

---

## 🚀 Getting Started & Detailed Run Guide

This project requires both a Python backend and a Node.js React frontend to run simultaneously.

### 📋 Prerequisites

Ensure you have the following installed on your system before proceeding:
- **Node.js** (v16.0 or higher) & **npm** - [Download here](https://nodejs.org/)
- **Python** (v3.8 or higher) - [Download here](https://www.python.org/downloads/)
- **Git** (optional, for cloning) - [Download here](https://git-scm.com/)

### 🛠️ Step 1: Clone the Repository

Clone this repository to your local machine:
```bash
git clone https://github.com/sanjay-m6/Meshy-3D-Model-Scraper-Downloader.git
cd Meshy-3D-Model-Scraper-Downloader
```

### ⚙️ Step 2: Set Up & Run the Python Backend

The backend handles the Playwright browser automation, downloading, and model format conversions.

1. **Navigate to the root project directory** (if you aren't already there).
2. **(Optional but recommended)** Create a virtual environment to keep dependencies clean:
   ```bash
   # Windows
   python -m venv .venv
   .venv\Scripts\activate

   # Mac/Linux
   python3 -m venv .venv
   source .venv/bin/activate
   ```
3. **Install the required Python packages**:
   ```bash
   pip install -r requirements.txt
   ```
4. **Install Playwright browsers** (Required for the web scraper to function):
   ```bash
   playwright install
   ```
5. **Start the Flask Backend Server**:
   ```bash
   python server.py
   ```
   *You should see output indicating the server is running on `http://localhost:5000`.* Keep this terminal window open.

### 💻 Step 3: Set Up & Run the React Frontend

The frontend provides the premium user interface to paste URLs and download models.

1. **Open a NEW terminal window/tab**.
2. **Navigate into the `src` directory** (or the root if package.json is there):
   ```bash
   npm install
   ```
3. **Start the Vite development server**:
   ```bash
   npm run dev
   ```
   *The terminal will output a local URL, typically `http://localhost:5173`. Click or open this link in your web browser.*

---

## 💡 How to Use the Application

1. **Open the web application** in your browser (`http://localhost:5173`).
2. **Find a 3D model** on Meshy that you have access to, and copy its URL.
3. **Paste the URL** into the application's search bar and click "Extract 3D Models".
4. **Wait for the extraction** to complete. You will see a terminal-like loading simulation in the UI while the backend spins up a browser, intercepts the model data, and begins downloading.
5. **Interact with the Model Cards**: As models are scraped, they will appear as interactive cards.
6. **Select your format**: Click the format you wish to download (e.g., FBX, OBJ, GLB). 
   - Formats that are instantly ready (like GLB or locally compiled OBJ/STL) will download immediately. 
   - Formats that are still compiling or generating will show a dynamic loading state. The UI will poll the server and automatically update the button when it's ready!

---

## ⚠️ Troubleshooting

- **Server Error (500) on Scrape**: Ensure you ran `playwright install`. The backend cannot start a browser if the binaries are missing.
- **CORS Issues**: Ensure both the frontend and backend are running on the default ports (`5173` for Vite and `5000` for Flask). The Vite config and Flask CORS settings are bound to these ports.
- **Models not downloading**: Check the Python backend terminal logs. It will print out detailed trace logs of what it is intercepting and if any errors occurred during de-compilation.

## 📄 License
This project is for educational and personal use.
