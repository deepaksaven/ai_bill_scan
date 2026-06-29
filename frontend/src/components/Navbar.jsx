import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function Navbar({ title }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="navbar">
      <div>
        <p className="eyebrow">AI-Assisted Billing System</p>
        <h1>{title}</h1>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
        {user && (
          <div style={{ textAlign: 'right' }}>
            <p style={{ margin: 0, fontWeight: 700 }}>{user.name}</p>
            <p style={{ margin: 0, fontSize: '0.8rem', color: '#6b7280', textTransform: 'capitalize' }}>
              {user.role}
            </p>
          </div>
        )}
        <button
          onClick={handleLogout}
          style={{ background: '#dc2626', padding: '0.5rem 1rem' }}
          type="button"
        >
          Logout
        </button>
      </div>
    </header>
  );
}

export default Navbar;
