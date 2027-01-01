import { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import {
  Gavel,
  User,
  ShieldCheck,
  Activity,
  Clock,
  Plus,
  Package,
  RefreshCw,
  Loader2,
  Trophy,
  CreditCard,
  Bell,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  CalendarDays,
} from "lucide-react";

import dashboardService from "../services/dashboardService.js";

const formatPrice = (amount, currency = "INR") =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount || 0);

const formatDate = (date) => {
  if (!date) return "Date unavailable";

  return new Date(date).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const activityIcons = {
  AUCTION_WON: Trophy,
  PAYMENT_SUCCESS: CheckCircle2,
  PAYMENT_FAILED: AlertCircle,
  BID_PLACED: Gavel,
  OUTBID: AlertCircle,
  AUCTION_ENDED: Clock,
};

function Dashboard() {
  const { user } = useSelector((state) => state.auth);

  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const response = await dashboardService.getDashboard();

      if (!response.success) {
        throw new Error(response.message || "Unable to load dashboard data.");
      }

      setDashboard(response.data);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to load dashboard. Please try again.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    dashboardService
      .getDashboard()
      .then((response) => {
        if (!active) return;

        if (!response.success) {
          throw new Error(response.message || "Unable to load dashboard data.");
        }

        setDashboard(response.data);
        setError("");
      })
      .catch((err) => {
        if (!active) return;

        setError(
          err.response?.data?.message ||
            err.message ||
            "Unable to load dashboard. Please try again.",
        );
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const stats = [
    {
      title: "Active Auctions",
      value: dashboard?.stats?.activeAuctions ?? 0,
      description:
        dashboard?.stats?.activeGenuineAuctions != null &&
        dashboard?.stats?.activeDemoAuctions != null
          ? `${dashboard.stats.activeGenuineAuctions} genuine · ${dashboard.stats.activeDemoAuctions} demo`
          : "Auctions currently running",
      icon: Gavel,
    },
    {
      title: "My Bids",
      value: dashboard?.stats?.myBids ?? 0,
      description: "Genuine bids placed",
      icon: Activity,
    },
    {
      title: "Won Auctions",
      value: dashboard?.stats?.wonAuctions ?? 0,
      description: "Genuine auctions won",
      icon: Trophy,
    },
    {
      title: "My Collection",
      value: dashboard?.stats?.collection ?? 0,
      description: "Successfully purchased items",
      icon: Package,
    },
  ];

  const wonAuctions = dashboard?.wonAuctions || [];
  const myCollection = dashboard?.myCollection || [];
  const recentActivity = dashboard?.recentActivity || [];

  return (
    <main className="min-h-screen bg-[#080d18] text-white">
      {/* Navigation */}
      <nav className="border-b border-white/10">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-5">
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

      <section className="mx-auto max-w-7xl px-6 py-10">
        {/* Dashboard heading */}
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div>
            <p className="text-sm font-medium text-indigo-400">
              YOUR WORKSPACE
            </p>

            <h1 className="mt-2 text-3xl font-bold md:text-4xl">
              Welcome, {user?.name}!
            </h1>

            <p className="mt-3 text-slate-400">
              Track your bidding activity, auction wins and purchases.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => loadDashboard(true)}
              disabled={loading || refreshing}
              className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-3 font-medium transition hover:bg-white/10 disabled:opacity-50"
            >
              <RefreshCw
                size={17}
                className={refreshing ? "animate-spin" : ""}
              />
              Refresh
            </button>

            {user?.role === "seller" && (
              <Link
                to="/seller/inventory"
                className="flex items-center gap-2 rounded-xl bg-indigo-500 px-5 py-3 font-semibold transition hover:bg-indigo-600"
              >
                <Plus size={19} />
                Submit Inventory
              </Link>
            )}

            {user?.role === "admin" && (
              <Link
                to="/admin/inventory"
                className="flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-3 font-semibold text-[#1a1303] transition hover:bg-amber-400"
              >
                <ShieldCheck size={19} />
                Review Inventory
              </Link>
            )}
          </div>
        </div>

        {/* Error state */}
        {error && (
          <div
            role="alert"
            className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-red-500/20 bg-red-500/10 p-5"
          >
            <div className="flex items-center gap-3">
              <AlertCircle className="shrink-0 text-red-400" size={21} />
              <p className="text-sm text-red-300">{error}</p>
            </div>

            <button
              onClick={() => loadDashboard()}
              className="rounded-lg bg-red-500/20 px-4 py-2 text-sm font-semibold text-red-300 hover:bg-red-500/30"
            >
              Try Again
            </button>
          </div>
        )}

        {/* Statistics */}
        <div className="mt-10 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((stat) => (
            <div
              key={stat.title}
              className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 transition hover:border-indigo-400/30"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-400">{stat.title}</p>

                <div className="rounded-xl bg-indigo-500/10 p-3 text-indigo-400">
                  <stat.icon size={22} />
                </div>
              </div>

              <h2 className="mt-5 text-3xl font-bold">
                {loading ? (
                  <Loader2 size={25} className="animate-spin text-indigo-400" />
                ) : (
                  stat.value
                )}
              </h2>

              <p className="mt-2 text-sm text-slate-500">{stat.description}</p>
            </div>
          ))}
        </div>

        {/* Won Auctions */}
        <section className="mt-10">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Trophy className="text-amber-400" size={23} />
              <div>
                <h2 className="text-xl font-bold">Won Auctions</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Auctions where you were selected as the winner.
                </p>
              </div>
            </div>

            <span className="rounded-full bg-amber-400/10 px-3 py-1 text-sm text-amber-300">
              {wonAuctions.length} wins
            </span>
          </div>

          {loading ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-10 text-center">
              <Loader2 className="mx-auto animate-spin text-indigo-400" />
              <p className="mt-3 text-sm text-slate-400">
                Loading your wins...
              </p>
            </div>
          ) : wonAuctions.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-10 text-center">
              <Trophy size={34} className="mx-auto text-slate-600" />
              <h3 className="mt-4 font-semibold">No wins yet</h3>
              <p className="mt-2 text-sm text-slate-500">
                Your successful auction wins will appear here.
              </p>
              <Link
                to="/auctions"
                className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-indigo-400 hover:text-indigo-300"
              >
                Explore auctions <ArrowRight size={16} />
              </Link>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {wonAuctions.map((auction) => (
                <Link
                  key={auction._id}
                  to={`/auctions/${auction._id}`}
                  className="group overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] transition hover:border-indigo-400/40"
                >
                  {auction.images?.length > 0 ? (
                    <img
                      src={auction.images[0]}
                      alt={auction.title}
                      className="h-48 w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-48 items-center justify-center bg-slate-800">
                      <Package size={45} className="text-slate-600" />
                    </div>
                  )}

                  <div className="p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="rounded-full bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-300">
                        Auction Won
                      </span>

                      <span className="text-xs capitalize text-slate-500">
                        {auction.category}
                      </span>
                    </div>

                    <h3 className="mt-4 text-lg font-bold transition group-hover:text-indigo-300">
                      {auction.title}
                    </h3>

                    <div className="mt-4 flex items-center justify-between">
                      <div>
                        <p className="text-xs text-slate-500">Winning amount</p>
                        <p className="mt-1 font-bold text-white">
                          {formatPrice(auction.currentPrice, auction.currency)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 text-sm text-indigo-400">
                        View auction <ArrowRight size={16} />
                      </div>
                    </div>

                    <p className="mt-4 text-xs text-slate-500">
                      Ended: {formatDate(auction.endTime)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* My Collection */}
        <section className="mt-12">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Package className="text-emerald-400" size={23} />
              <div>
                <h2 className="text-xl font-bold">My Collection</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Items you won and successfully paid for.
                </p>
              </div>
            </div>

            <span className="rounded-full bg-emerald-400/10 px-3 py-1 text-sm text-emerald-300">
              {myCollection.length} items
            </span>
          </div>

          {loading ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-10 text-center">
              <Loader2 className="mx-auto animate-spin text-indigo-400" />
              <p className="mt-3 text-sm text-slate-400">
                Loading your collection...
              </p>
            </div>
          ) : myCollection.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-10 text-center">
              <Package size={35} className="mx-auto text-slate-600" />
              <h3 className="mt-4 font-semibold">Your collection is empty</h3>
              <p className="mt-2 text-sm text-slate-500">
                Once you win an auction and complete payment, your item will
                appear here.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {myCollection.map((item) => {
                const auction = item.auction;
                const payment = item.payment;

                if (!auction) return null;

                return (
                  <Link
                    key={auction._id}
                    to={`/auctions/${auction._id}`}
                    className="group overflow-hidden rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.03] transition hover:border-emerald-400/50"
                  >
                    {auction.images?.length > 0 ? (
                      <img
                        src={auction.images[0]}
                        alt={auction.title}
                        className="h-48 w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-48 items-center justify-center bg-slate-800">
                        <Package size={45} className="text-slate-600" />
                      </div>
                    )}

                    <div className="p-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="flex items-center gap-2 rounded-full bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                          <CheckCircle2 size={14} />
                          Payment Completed
                        </span>

                        <span className="text-xs capitalize text-slate-500">
                          {auction.category}
                        </span>
                      </div>

                      <h3 className="mt-4 text-lg font-bold transition group-hover:text-emerald-300">
                        {auction.title}
                      </h3>

                      <div className="mt-4 grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-xs text-slate-500">Amount Paid</p>
                          <p className="mt-1 font-bold text-emerald-300">
                            {formatPrice(
                              payment.amount / 100,
                              payment.currency,
                            )}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-slate-500">Seller</p>
                          <p className="mt-1 font-medium">
                            {auction.seller?.name || "Seller"}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-4">
                        <p className="text-xs text-slate-500">
                          Paid: {formatDate(payment.capturedAt)}
                        </p>

                        <span className="flex items-center gap-1 text-sm text-emerald-300">
                          View item <ArrowRight size={15} />
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent Activity and Account Information */}
        <div className="mt-12 grid gap-5 lg:grid-cols-2">
          <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-7">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Clock className="text-indigo-400" size={22} />
                <h2 className="text-xl font-semibold">Recent Activity</h2>
              </div>

              <div className="flex items-center gap-2 text-sm text-slate-400">
                <Bell size={16} />
                {dashboard?.unreadNotifications ?? 0} unread
              </div>
            </div>

            {loading ? (
              <div className="py-10 text-center">
                <Loader2 className="mx-auto animate-spin text-indigo-400" />
                <p className="mt-3 text-sm text-slate-400">
                  Loading activity...
                </p>
              </div>
            ) : recentActivity.length === 0 ? (
              <div className="py-10 text-center">
                <Activity size={32} className="mx-auto text-slate-600" />
                <p className="mt-4 text-sm text-slate-400">
                  Your auction activity will appear here.
                </p>
              </div>
            ) : (
              <div className="mt-6 space-y-5">
                {recentActivity.map((activity) => {
                  const Icon = activityIcons[activity.type] || Bell;

                  return (
                    <div
                      key={activity._id}
                      className="flex gap-4 border-b border-white/5 pb-5 last:border-0 last:pb-0"
                    >
                      <div className="h-fit rounded-xl bg-indigo-500/10 p-3 text-indigo-400">
                        <Icon size={19} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{activity.title}</p>
                        <p className="mt-1 text-sm leading-6 text-slate-400">
                          {activity.message}
                        </p>
                        <p className="mt-2 text-xs text-slate-500">
                          {formatDate(activity.createdAt)}
                        </p>
                      </div>

                      {!activity.readAt && (
                        <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-indigo-400" />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-7">
            <div className="flex items-center gap-3">
              <ShieldCheck className="text-indigo-400" size={22} />
              <h2 className="text-xl font-semibold">Account Information</h2>
            </div>

            <div className="mt-7 space-y-6">
              <div className="flex items-start gap-4">
                <User size={19} className="mt-1 text-slate-500" />
                <div>
                  <p className="text-sm text-slate-500">Full Name</p>
                  <p className="mt-1 font-medium">{user?.name}</p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <CreditCard size={19} className="mt-1 text-slate-500" />
                <div>
                  <p className="text-sm text-slate-500">Email Address</p>
                  <p className="mt-1 font-medium">{user?.email}</p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <ShieldCheck size={19} className="mt-1 text-slate-500" />
                <div>
                  <p className="text-sm text-slate-500">Account Role</p>
                  <p className="mt-1 capitalize font-medium">{user?.role}</p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <CalendarDays size={19} className="mt-1 text-slate-500" />
                <div>
                  <p className="text-sm text-slate-500">Dashboard Status</p>
                  <p className="mt-1 font-medium text-emerald-400">
                    Connected to live database
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Explore Auctions */}
        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-400/20 bg-indigo-500/[0.06] p-7">
          <div>
            <h2 className="text-lg font-bold">Discover more auctions</h2>
            <p className="mt-2 text-sm text-slate-400">
              Explore available items and find your next opportunity.
            </p>
          </div>

          <Link
            to="/auctions"
            className="flex items-center gap-2 rounded-xl bg-indigo-500 px-5 py-3 font-semibold transition hover:bg-indigo-600"
          >
            Explore Auctions <ArrowRight size={17} />
          </Link>
        </div>
      </section>

      <footer className="border-t border-white/10 px-6 py-7 text-center text-sm text-slate-500">
        BidSphere © 2026 - Built for scalable real-time auctions
      </footer>
    </main>
  );
}

export default Dashboard;
