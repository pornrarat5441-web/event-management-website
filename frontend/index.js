import { createElement, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import {
    BrowserRouter,
    Navigate,
    Route,
    Routes,
} from 'react-router-dom';
import './style.css';
import VisitorRegister from './src/pages/register.jsx';
import Login from './src/pages/login.jsx';
import Home from './src/pages/home.jsx';

const statusElement = document.querySelector('#api-status');
const rootElement = document.querySelector('#root');
const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';

if (!rootElement) {
    throw new Error('React root element was not found');
}

createRoot(rootElement).render(
    createElement(
        StrictMode,
        null,
        createElement(
            BrowserRouter,
            null,
            createElement(
                Routes,
                null,
                createElement(Route, {
                    path: '/',
                    element: createElement(VisitorRegister),
                }),
                createElement(Route, {
                    path: '/register',
                    element: createElement(VisitorRegister),
                }),
                createElement(Route, {
                    path: '/login',
                    element: createElement(Login),
                }),
                createElement(Route, {
                    path: '/home',
                    element: createElement(Home),
                }),
                createElement(Route, {
                    path: '*',
                    element: createElement(Navigate, {
                        to: '/',
                        replace: true,
                    }),
                }),
            ),
        ),
    ),
);

async function checkBackend() {
    try {
        const response = await fetch(`${apiUrl}/api/health`);

        if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();
        if (statusElement) {
            statusElement.textContent = `เชื่อมต่อสำเร็จ: ${data.message}`;
        }
    } catch (error) {
        if (statusElement) {
            statusElement.textContent = 'เชื่อมต่อ Backend ไม่สำเร็จ';
        }
        console.error('Backend connection failed:', error);
    }
}

checkBackend();