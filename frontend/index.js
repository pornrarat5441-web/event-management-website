import { createElement, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import {
    BrowserRouter,
    Navigate,
    Route,
    Routes,
} from 'react-router-dom';

import './style.css';

import Home from './src/pages/home.jsx';
import About from './src/pages/about.jsx';
import Login from './src/pages/login.jsx';
import VisitorRegister from './src/pages/register.jsx';
import VendorRegister from './src/pages/register-vendor.jsx';
import VerifyEmail from './src/pages/verify-email.jsx';
import Profile from './src/pages/profile.jsx';
import VisitorLayout from './src/components/VisitorLayout.jsx';
import EventDetail from './src/pages/event-detail.jsx';
import Events from './src/pages/events.jsx';
import MyTickets from './src/pages/my-tickets.jsx';
import Orders, {OrderDetail,} from './src/pages/orders.jsx';
import ErrorPage from './src/pages/error-page.jsx';
import Favorites from './src/pages/favorites.jsx';
import SelectTicket from './src/pages/select-ticket.jsx';
import TicketDetail from './src/pages/ticket-detail.jsx';

// Vendor section
import vendorEvent from './src/pages/vendorPage/vendorEvent.jsx';
import VendorSearch from './src/pages/vendorPage/vendorSearch.jsx';
import VendorProducts from './src/pages/vendorPage/vendorProduct.jsx';
import VendorShopEdit from './src/pages/vendorPage/vendorShopEdit.jsx';
import VendorReserve from './src/pages/vendorPage/vendorReserve.jsx';
import VendorNavbar from './src/components/VendorNavbar.jsx';
import SiteFooter from './src/components/SiteFooter.jsx';

// Providers และ Protected Route
import { AuthProvider } from './src/api/AuthProvider.jsx';
import { FavoritesProvider } from './src/api/FavoritesProvider.jsx';
import ProtectedRoute from './src/routes/ProtectedRoute.jsx';

const statusElement = document.querySelector('#api-status');
const rootElement = document.querySelector('#root');

const apiUrl =
    import.meta.env.VITE_API_URL ||
    'http://localhost:3000';

if (!rootElement) {
    throw new Error('React root element was not found');
}

const routes = createElement(
    Routes,
    null,

    // หน้า Home สาธารณะ
    createElement(Route, {
        path: '/',
        element: createElement(Home),
    }),

    // สมัคร Visitor
    createElement(Route, {
        path: '/register',
        element: createElement(VisitorRegister),
    }),

    // สมัคร Vendor
    createElement(Route, {
        path: '/register/vendor',
        element: createElement(VendorRegister),
    }),

    // Login
    createElement(Route, {
        path: '/login',
        element: createElement(Login),
    }),

    // Verify Email
    createElement(Route, {
        path: '/verify-email',
        element: createElement(VerifyEmail),
    }),

    // Vendor event page
    createElement(Route, {
        path: '/vendor-event',
        element: createElement(vendorEvent),
    }),

    // Vendor Search — สำหรับบัญชี Vendor เท่านั้น
    createElement(Route, {
        path: '/vendor-search-event',

        element: createElement(
            ProtectedRoute,
            {
                role: 'VENDOR',
            },

            createElement(
                'div',
                {
                    className:
                        'eh-vendor-shell min-h-screen flex flex-col',
                },

                createElement(VendorNavbar),

                createElement(
                    'div',
                    { className: 'flex-1' },
                    createElement(VendorSearch),
                ),

                createElement(SiteFooter, {
                    showContact: false,
                }),
            ),
        ),
    }),

    // Vendor profile and products
    createElement(Route, {
        path: '/vendors/:id',
        element: createElement(VendorProducts),
    }),

    // Vendor shop edit
    createElement(Route, {
        path: '/vendors/:id/edit',
        element: createElement(VendorShopEdit),
    }),

    // Vendor's reservations
    createElement(Route, {
        path: '/vendors/:id/reservation',
        element: createElement(VendorReserve),
    }),

    // URL เก่า /home ให้กลับหน้า Home ใหม่
    createElement(Route, {
        path: '/home',
        element: createElement(Navigate, {
            to: '/',
            replace: true,
        }),
    }),

    // หน้าส่วนตัวของ Visitor
    // ใช้ Navbar, Footer และการตรวจสิทธิ์ร่วมกัน
    createElement(
        Route,
        {
            element: createElement(
                ProtectedRoute,
                { role: 'VISITOR' },
                createElement(VisitorLayout),
            ),
        },

        createElement(Route, {
            path: '/profile',
            element: createElement(Profile),
        }),

        createElement(Route, {
            path: '/my-tickets',
            element: createElement(MyTickets),
        }),

        createElement(Route, {
            path: '/my-tickets/:ticketId',
            element: createElement(TicketDetail),
        }),

        createElement(Route, {
            path: '/orders',
            element: createElement(Orders),
        }),

        createElement(Route, {
            path: '/orders/:orderId',
            element: createElement(OrderDetail),
        }),

        createElement(Route, {
            path: '/favorites',
            element: createElement(Favorites),
        }),

        // Visitor เลือกประเภทตั๋ว
        createElement(Route, {
            path: '/events/:slug/tickets',
            element: createElement(SelectTicket),
        }),
    ),

    // About
    createElement(Route, {
        path: '/about',
        element: createElement(
            Home,
            null,
            createElement(About),
        ),
    }),

    // Event Detail
    createElement(Route, {
        path: '/events/:slug',
        element: createElement(
            Home,
            null,
            createElement(EventDetail),
        ),
    }),

    // Events
    createElement(Route, {
        path: '/events',
        element: createElement(
            Home,
            null,
            createElement(Events),
        ),
    }),

    // ไม่มีสิทธิ์เข้าถึง
    createElement(Route, {
        path: '/403',
        element: createElement(ErrorPage, {
            code: 403,
        }),
    }),

    // URL ที่ไม่มีอยู่ในเว็บไซต์
    createElement(Route, {
        path: '*',
        element: createElement(ErrorPage, {
            code: 404,
        }),
    }),
);

// React Application
createRoot(rootElement).render(
    createElement(
        StrictMode,
        null,

        createElement(
            BrowserRouter,
            null,

            createElement(
                AuthProvider,
                null,

                createElement(
                    FavoritesProvider,
                    null,
                    routes,
                ),
            ),
        ),
    ),
);

// ตรวจสอบการเชื่อมต่อ Backend
async function checkBackend() {
    try {
        const response = await fetch(
            `${apiUrl}/api/health`,
        );

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();

        if (statusElement) {
            statusElement.textContent =
                `เชื่อมต่อสำเร็จ: ${data.message}`;
        }
    } catch (error) {
        if (statusElement) {
            statusElement.textContent =
                'เชื่อมต่อ Backend ไม่สำเร็จ';
        }

        console.error(
            'Backend connection failed:',
            error,
        );
    }
}

checkBackend();