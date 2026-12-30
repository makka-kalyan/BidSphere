import { Navigate, Outlet } from "react-router-dom";
import { useSelector } from "react-redux";

function ProtectedRoute({ allowedRoles = [] }) {
  const { user, isAuthenticated, authChecked } = useSelector(
    (state) => state.auth,
  );

  if (!authChecked) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#080d18] text-white">
        <p className="text-slate-400">Verifying authentication...</p>
      </main>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(user?.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}

export default ProtectedRoute;
