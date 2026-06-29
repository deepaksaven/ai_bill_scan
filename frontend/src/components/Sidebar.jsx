import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const links = [
  { path: '/', label: 'Dashboard' },
  { path: '/products', label: 'Products' },
  { path: '/billing', label: 'Billing' },
  { path: '/scanner', label: '📷 Scanner' },
];

function Sidebar() {
  const { user } = useAuth();

  return (
    <aside className="sidebar">
      <div style={{ marginBottom: '2rem' }}>
        <h2 style={{ margin: 0 }}>Milkal</h2>
        {user && (
          <p style={{ margin: '0.4rem 0 0', fontSize: '0.75rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {user.role}
          </p>
        )}
      </div>
      <nav>
        {links.map((link) => (
          <NavLink
            className={({ isActive }) => isActive ? 'sidebar-link active' : 'sidebar-link'}
            end={link.path === '/'}
            key={link.path}
            to={link.path}
          >
            {link.label}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}

export default Sidebar;
