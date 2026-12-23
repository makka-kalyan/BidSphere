import { Link } from "react-router-dom";
import { Clock3, Gavel, Tag } from "lucide-react";

const formatPrice = (price) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(price || 0);

const formatDate = (date) =>
  new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

function AuctionCard({ auction }) {
  const image = auction.images?.[0];

  return (
    <article className="group overflow-hidden rounded-2xl border border-white/10 bg-[#111827] transition duration-300 hover:-translate-y-1 hover:border-indigo-400/40">
      <div className="relative h-52 overflow-hidden bg-slate-800">
        {image ? (
          <img
            src={image}
            alt={auction.title}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <Gavel size={48} className="text-slate-600" />
          </div>
        )}

        <span className="absolute left-4 top-4 rounded-full border border-white/10 bg-black/60 px-3 py-1 text-xs font-semibold capitalize text-white backdrop-blur">
          {auction.status}
        </span>
      </div>

      <div className="p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-xs capitalize text-indigo-300">
            <Tag size={13} />
            {auction.category}
          </span>

          <span className="text-xs capitalize text-slate-400">
            {auction.condition}
          </span>
        </div>

        <h3 className="line-clamp-2 min-h-14 text-lg font-semibold text-white">
          {auction.title}
        </h3>

        <div className="mt-5 border-t border-white/10 pt-4">
          <p className="text-xs text-slate-400">Current Price</p>

          <p className="mt-1 text-2xl font-bold text-emerald-400">
            {formatPrice(auction.currentPrice)}
          </p>

          <p className="mt-1 text-xs text-slate-500">
            Starting at {formatPrice(auction.startingPrice)}
          </p>
        </div>

        <div className="mt-5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-slate-500">Seller</p>
            <p className="truncate text-sm text-slate-300">
              {auction.seller?.name || "Unknown seller"}
            </p>
          </div>

          <div className="text-right">
            <p className="flex items-center justify-end gap-1 text-xs text-slate-500">
              <Clock3 size={12} />
              Ends
            </p>
            <p className="mt-1 text-sm text-slate-300">
              {formatDate(auction.endTime)}
            </p>
          </div>
        </div>

        <Link
          to={`/auctions/${auction._id}`}
          className="mt-5 flex w-full items-center justify-center rounded-xl bg-indigo-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-600"
        >
          View Auction
        </Link>
      </div>
    </article>
  );
}

export default AuctionCard;
