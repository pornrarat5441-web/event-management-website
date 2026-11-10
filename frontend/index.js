import './style.css';

const statusElement = document.querySelector('#api-status');
const apiUrl = import.meta.env.VITE_API_URL;

async function checkBackend() {
    try {
        const response = await fetch(`${apiUrl}/api/health`);

        if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();
        statusElement.textContent = `เชื่อมต่อสำเร็จ: ${data.message}`;
    } catch (error) {
        statusElement.textContent = 'เชื่อมต่อ Backend ไม่สำเร็จ';
        console.error('Backend connection failed:', error);
    }
}

checkBackend();