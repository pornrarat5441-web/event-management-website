import '../event-management-website/style.css';

console.log('Vite is working!');

const app = document.querySelector('#app');

app.innerHTML = `
    <h1>Hello Vite!</h1>
    <p>This is my first Vite project.</p>
    <button id="click-btn">Click Me</button>
`;

const button = document.querySelector('#click-btn');

button.addEventListener('click', () => {
    alert('Hello JavaScript!');
});