import { useEffect, useState } from 'react';
import {
  availableStock,
  subscribeInventory,
  subscribeInventoryTransactions,
} from '../../services/blanketRunService';
import { formatDateTime, formatItemLabel } from '../../lib/format';
import { MEDIA } from '../../lib/media';
import { MediaImage } from '../../components/MediaImage';
import { ErrorBanner, LoadingSkeleton } from '../../components/States';
import type { InventoryItem, InventoryTransaction } from '../../types';

export function AdminInventory() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    setLoading(true);
    setError('');
    let invLoaded = false;
    let txLoaded = false;
    const markDone = () => {
      if (invLoaded && txLoaded) setLoading(false);
    };
    const unsubInv = subscribeInventory(
      (data) => {
        setItems(data);
        invLoaded = true;
        markDone();
      },
      (err) => {
        setError(err.message || 'Unable to load inventory.');
        setLoading(false);
      }
    );
    const unsubTx = subscribeInventoryTransactions(
      (data) => {
        setTransactions(data);
        txLoaded = true;
        markDone();
      },
      (err) => {
        setError(err.message || 'Unable to load inventory transactions.');
        setLoading(false);
      }
    );
    return () => {
      unsubInv();
      unsubTx();
    };
  }, [retryKey]);

  const load = () => setRetryKey((k) => k + 1);

  const blanket = items.find((i) => i.itemType === 'BLANKET');
  const jacket = items.find((i) => i.itemType === 'JACKET');

  const renderCard = (title: string, img: string, item?: InventoryItem) => {
    const wh = item?.warehouseQuantity ?? 0;
    const res = item?.reservedQuantity ?? 0;
    const avail = availableStock(item);
    const transit = item?.inTransitQuantity ?? 0;
    const dist = item?.distributedQuantity ?? 0;
    const lost = item?.lostQuantity ?? 0;

    return (
      <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
        <div className="flex items-center gap-4">
          <MediaImage
            src={img}
            alt={title}
            className="h-20 w-20 rounded-2xl border border-[#E2E8F0] object-cover"
          />
          <div>
            <h2 className="font-display text-2xl font-extrabold text-[#0F172A]">{title}</h2>
            <p className="mt-1 text-sm font-semibold text-[#64748B]">
              Available Stock = Warehouse − Reserved
            </p>
            <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-[#1D5BF5]">
              {avail} <span className="text-sm font-bold text-[#64748B]">available</span>
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-xl bg-[#F8FAFC] p-3">
            <p className="text-xs font-bold text-[#64748B]">Warehouse</p>
            <p className="mt-1 font-display text-xl font-extrabold tabular-nums text-[#0F172A]">{wh}</p>
          </div>
          <div className="rounded-xl bg-[#EFF6FF] p-3">
            <p className="text-xs font-bold text-[#1D4ED8]">Reserved</p>
            <p className="mt-1 font-display text-xl font-extrabold tabular-nums text-[#1D4ED8]">{res}</p>
          </div>
          <div className="rounded-xl bg-[#FFF7ED] p-3">
            <p className="text-xs font-bold text-[#C2410C]">In Transit</p>
            <p className="mt-1 font-display text-xl font-extrabold tabular-nums text-[#C2410C]">{transit}</p>
          </div>
          <div className="rounded-xl bg-[#ECFDF5] p-3">
            <p className="text-xs font-bold text-[#15803D]">Distributed</p>
            <p className="mt-1 font-display text-xl font-extrabold tabular-nums text-[#15803D]">{dist}</p>
          </div>
          <div className="rounded-xl bg-[#FEF2F2] p-3">
            <p className="text-xs font-bold text-[#B91C1C]">Lost/Damaged</p>
            <p className="mt-1 font-display text-xl font-extrabold tabular-nums text-[#B91C1C]">{lost}</p>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0F172A]">
          Warehouse Inventory
        </h1>
        <p className="mt-1 text-sm font-medium text-[#64748B]">
          Stock updates automatically from verified warehouse handovers, reservations, dispatches, and shelter confirmations. Manual overrides are disabled for audit accuracy.
        </p>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            {renderCard('Blankets', MEDIA.foldedBlueBlanket, blanket)}
            {renderCard('Jackets', MEDIA.winterPufferJacket, jacket)}
          </div>

          <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-sm">
            <div className="border-b border-[#E2E8F0] px-6 py-4">
              <h2 className="font-display text-lg font-extrabold text-[#0F172A]">
                Inventory Transaction Ledger
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left">
                <thead>
                  <tr className="bg-[#F8FAFC] text-xs font-bold text-[#64748B]">
                    <th className="px-4 py-3">Time</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Item</th>
                    <th className="px-4 py-3 text-right">Warehouse Δ</th>
                    <th className="px-4 py-3 text-right">Reserved Δ</th>
                    <th className="px-4 py-3 text-right">In-Transit Δ</th>
                    <th className="px-4 py-3 text-right">Distributed Δ</th>
                    <th className="px-4 py-3">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] text-sm">
                  {transactions.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-sm font-medium text-[#64748B]">
                        No inventory transactions recorded yet.
                      </td>
                    </tr>
                  ) : (
                    transactions.map((tx) => {
                      const fmtDelta = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `${n}` : '0');
                      return (
                        <tr key={tx.operationKey} className="hover:bg-[#F8FAFC]">
                          <td className="px-4 py-3 text-xs font-medium text-[#64748B]">
                            {formatDateTime(tx.createdAt)}
                          </td>
                          <td className="px-4 py-3 text-xs font-extrabold text-[#0F172A]">
                            {tx.transactionType.replace(/_/g, ' ')}
                          </td>
                          <td className="px-4 py-3 font-semibold text-[#334155]">
                            {formatItemLabel(tx.itemType)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-bold tabular-nums text-[#0F172A]">
                            {fmtDelta(tx.warehouseDelta)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-bold tabular-nums text-[#1D4ED8]">
                            {fmtDelta(tx.reservedDelta)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-bold tabular-nums text-[#C2410C]">
                            {fmtDelta(tx.inTransitDelta)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-bold tabular-nums text-[#15803D]">
                            {fmtDelta(tx.distributedDelta)}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#475569]">{tx.note}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
