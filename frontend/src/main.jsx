import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import './styles/reset.css'
import './styles/variables.css'
import './styles/base.css'
import './styles/component-overrides.css'
import './styles/exams.css'
import './styles/commerce.css'
import './components/Header/Header.css'
import './components/Footer/Footer.css'
import './components/Hero/Hero.css'
import './components/MovieCard/MovieCard.css'
import './components/MovieList/MovieList.css'
import App from './App.jsx'
import ExamsPage from './pages/ExamsPage/ExamsPage.jsx'
import ExamCreatePage from './pages/ExamCreatePage/ExamCreatePage.jsx'
import CatalogPage from './pages/CatalogPage/CatalogPage.jsx'
import ProductCreatePage from './pages/ProductCreatePage/ProductCreatePage.jsx'
import ProductEditPage from './pages/ProductEditPage/ProductEditPage.jsx'
import ProductDetailPage from './pages/ProductDetailPage/ProductDetailPage.jsx'
import CartPage from './pages/CartPage/CartPage.jsx'
import LoginPage from './pages/LoginPage/LoginPage.jsx'
import OrdersPage from './pages/OrdersPage/OrdersPage.jsx'
import RequireAuth from './components/RequireAuth/RequireAuth.jsx'
import RequireStaff from './components/RequireStaff/RequireStaff.jsx'
import { AuthProvider } from './contexts/AuthContext.jsx'
import { CartProvider } from './contexts/CartContext.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <CartProvider>
          <Routes>
            <Route path="/" element={<App />} />
            <Route path="/exams" element={<ExamsPage />} />
            <Route path="/exams/new" element={<ExamCreatePage />} />
            <Route path="/catalog" element={<CatalogPage />} />
            <Route
              path="/catalog/new"
              element={
                <RequireStaff>
                  <ProductCreatePage />
                </RequireStaff>
              }
            />
            <Route
              path="/catalog/:id/edit"
              element={
                <RequireStaff>
                  <ProductEditPage />
                </RequireStaff>
              }
            />
            <Route path="/catalog/:id" element={<ProductDetailPage />} />
            <Route path="/cart" element={<CartPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/orders"
              element={
                <RequireAuth>
                  <OrdersPage />
                </RequireAuth>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <Toaster
            position="top-right"
            toastOptions={{
              duration: 2600,
              className: 'app-toast',
            }}
          />
        </CartProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
