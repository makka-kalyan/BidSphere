import { useSelector } from "react-redux";
import { Gavel, User, ShieldCheck, Activity, Clock, Plus } from "lucide-react";
import { Link } from "react-router-dom";

function Dashboard() {
  const { user } = useSelector((state) => state.auth);

  const stats = [
    {
      title: "Active Auctions",
      value: "0",
      icon: Gavel,
      description: "Auctions currently running",
    },
    {
      title: "My Bids",
      value: "0",
      icon: Activity,
      description: "Your bidding activity",
    },
    {
      title: "Won Auctions",
      value: "0",
      icon: ShieldCheck,
      description: "Auctions you have won",
    },
  ];

  return (
    <main className="min-h-screen bg-[#080d18] text-white">
      <nav className="border-b border-white/10">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <Link to="/" className="flex items-center gap-3">
            <div className="rounded-xl bg-indigo-500 p-2">
              <Gavel size={24} />
            </div>

            <span className="text-2xl font-bold tracking-tight">
              Bid<span className="text-indigo-400">Sphere</span>
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
              <User size={19} className="text-indigo-400" />
            </div>

            <div>
              <p className="text-sm font-semibold">{user?.name}</p>
              <p className="text-xs capitalize text-slate-400">{user?.role}</p>
            </div>
          </div>
        </div>
      </nav>

      <section className="mx-auto max-w-7xl px-6 py-12">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div>
            <p className="text-sm font-medium text-indigo-400">
              YOUR WORKSPACE
            </p>

            <h1 className="mt-2 text-4xl font-bold">Welcome, {user?.name}!</h1>

            <p className="mt-3 text-slate-400">
              Manage your auctions and track your bidding activity.
            </p>
          </div>

          <button
            disabled
            title="Auction creation will be available in the next phase"
            className="flex cursor-not-allowed items-center gap-2 rounded-xl bg-indigo-500/50 px-5 py-3 font-semibold text-white/70"
          >
            <Plus size={19} />
            Create Auction
          </button>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {stats.map((stat) => (
            <div
              key={stat.title}
              className="rounded-2xl border border-white/10 bg-white/[0.03] p-6"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-400">{stat.title}</p>

                <div className="rounded-xl bg-indigo-500/10 p-3 text-indigo-400">
                  <stat.icon size={22} />
                </div>
              </div>

              <h2 className="mt-5 text-3xl font-bold">{stat.value}</h2>

              <p className="mt-2 text-sm text-slate-500">{stat.description}</p>
            </div>
          ))}
        </div>

        <div className="mt-8 grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-7">
            <div className="flex items-center gap-3">
              <Clock className="text-indigo-400" size={22} />
              <h2 className="text-xl font-semibold">Recent Activity</h2>
            </div>

            <p className="mt-5 text-sm text-slate-400">
              Your auction activity will appear here.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-7">
            <div className="flex items-center gap-3">
              <ShieldCheck className="text-indigo-400" size={22} />
              <h2 className="text-xl font-semibold">Account Information</h2>
            </div>

            <div className="mt-5 space-y-4 text-sm">
              <div>
                <p className="text-slate-500">Full Name</p>
                <p className="mt-1 font-medium">{user?.name}</p>
              </div>

              <div>
                <p className="text-slate-500">Email Address</p>
                <p className="mt-1 font-medium">{user?.email}</p>
              </div>

              <div>
                <p className="text-slate-500">Account Role</p>
                <p className="mt-1 capitalize font-medium">{user?.role}</p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

export default Dashboard;
