import { Outlet, useLocation } from 'react-router-dom';
import Navbar from './Navbar';
import Sidebar from './Sidebar';

const pageTitles = {
  '/': 'Dashboard',
  '/products': 'Products',
  '/billing': 'Billing',
  '/scanner': 'Scanner',
};

function Layout() {
  const location = useLocation();
  const title = pageTitles[location.pathname] || 'Dashboard';

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="main-content">
        <Navbar title={title} />
        <Outlet />
      </main>
    </div>
  );
}

export default Layout;
