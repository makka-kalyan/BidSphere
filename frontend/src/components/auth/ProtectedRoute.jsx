import { Navigate, Outlet } from "react-router-dom";
import { useSelector } from "react-redux";

function ProtectedRoute() {
  const { isAuthenticated, authChecked } = useSelector((state) => state.auth);

  // Wait until session restoration is complete
  if (!authChecked) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#080d18] text-white">
        <p className="text-slate-400">Verifying authentication...</p>
      </main>
    );
  }

  // Redirect unauthenticated users to login
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // Allow authenticated users to access protected pages
  return <Outlet />;
}

export default ProtectedRoute;
