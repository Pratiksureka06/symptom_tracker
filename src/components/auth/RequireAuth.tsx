import React, { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';

/**
 * Sends signed-out visitors to the sign-in page and back here afterwards.
 *
 * This is for a smooth experience only. The real protection is on the
 * server, which refuses every personal-data request without a valid session,
 * so bypassing this component in the browser reveals nothing.
 */
const RequireAuth: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { currentUser, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center text-sm text-[rgb(var(--ink-soft))]" role="status">
        Loading…
      </div>
    );
  }
  if (!currentUser) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <>{children}</>;
};

export default RequireAuth;
