"use client";

import { useCallback, useMemo, useState } from "react";
import { Copy, Eraser, MoreHorizontal, Plus, ScanLine, Share2, Trash2 } from "lucide-react";
import { GroceryItem, MonthlyItem, TotalOf } from "@/types";
import { useAuth } from "@/hooks/useAuth";
import { useBills } from "@/hooks/useBills";
import { useCatalog } from "@/hooks/useCatalog";
import { useCloudSync } from "@/hooks/useCloudSync";
import { useItemPrices } from "@/hooks/useItemPrices";
import { useMonthlyLists } from "@/hooks/useMonthlyLists";
import { monthKey, monthLabel } from "@/lib/months";
import { Bill, PriceContext, estimateItem, monthCosts, typedKey } from "@/lib/pricing/bills";
import { priceUnit } from "@/lib/pricing/line-total";
import { rememberQuantity } from "@/lib/quantities";
import { shareList } from "@/lib/share-list";
import AddBillSheet from "@/components/billing/AddBillSheet";
import BillHistorySheet from "@/components/billing/BillHistorySheet";
import ConfirmDialog from "@/components/ConfirmDialog";
import GroceryCatalog from "@/components/GroceryCatalog";
import Header from "@/components/Header";
import ItemSheet from "@/components/ItemSheet";
import LoginScreen from "@/components/LoginScreen";
import { Logo } from "@/components/Logo";
import MonthlyList from "@/components/MonthlyList";
import MonthSelector from "@/components/MonthSelector";
import MonthSummary from "@/components/MonthSummary";
import SettingsSheet from "@/components/SettingsSheet";
import Toast, { ToastMessage } from "@/components/Toast";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";

export default function HomePage() {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center">
        <Logo className="h-24 w-24" />
      </div>
    );
  }
  return isAuthenticated ? <Basket /> : <LoginScreen />;
}

const newId = () => Date.now() + Math.random();

function Basket() {
  const [month, setMonth] = useState(() => monthKey(new Date()));
  const [panel, setPanel] = useState<"catalog" | "settings" | "month" | "add-bill" | "bills" | null>(null);
  const [openItemId, setOpenItemId] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<"clear" | "delete" | null>(null);
  const [billToDelete, setBillToDelete] = useState<Bill | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const closeToast = useCallback(() => setToast(null), []);

  const months = useMonthlyLists();
  const catalog = useCatalog();
  const prices = useItemPrices();
  const billing = useBills();
  const { lists } = months;
  const ready = months.loaded && catalog.loaded && prices.loaded && billing.loaded;

  const sync = useCloudSync({
    ready,
    local: { lists, prices: prices.prices, overlay: catalog.overlay, bills: billing.byId },
    setLists: months.setLists,
    setPrices: prices.setPrices,
    setOverlay: catalog.setOverlay,
    setBills: billing.setBills,
  });

  const monthKeys = useMemo(
    () => [...new Set([...Object.keys(lists), month, monthKey(new Date())])].sort().reverse(),
    [lists, month]
  );
  const data = lists[month] ?? { items: [] };
  const { items } = data;
  const boughtCount = items.filter((item) => item.checked).length;
  const openItem = items.find((item) => item.id === openItemId);
  const monthName = monthLabel(month);

  // The latest earlier month with items, to start a new list from.
  const previous = monthKeys.find((key) => key < month && lists[key]?.items.length);
  const copyable = previous
    ? lists[previous].items.filter(
        (old) => !items.some((item) => item.marathiName === old.marathiName && item.name === old.name)
      )
    : [];

  const priceContext: PriceContext = { learned: billing.learned, typed: prices.prices };
  const costs = monthCosts(month, items, billing.bills, priceContext);
  const estimateOf = (item: MonthlyItem) => estimateItem(item, priceContext);
  const totalOf: TotalOf = (item) => costs.paidByItem.get(item.id) ?? estimateOf(item).total;

  const addItem = (item: GroceryItem, quantity: string) =>
    months.addItems(month, [
      {
        id: newId(),
        catalogItemId: item.id,
        marathiName: item.marathiName,
        name: item.englishName,
        category: item.category,
        quantity,
        checked: false,
        addedAt: new Date().toISOString(),
      },
    ]);

  const copyPrevious = () => {
    months.addItems(
      month,
      copyable.map((item) => ({ ...item, id: newId(), price: undefined, checked: false, addedAt: new Date().toISOString() }))
    );
    setPanel(null);
    setToast({ text: `Copied ${copyable.length} items from ${monthLabel(previous!)}` });
  };

  const removeItem = (item: MonthlyItem) => {
    months.removeItem(month, item.id);
    setOpenItemId(null);
    setToast({
      text: `Removed ${item.marathiName}`,
      action: { label: "Undo", run: () => months.addItems(month, [item]) },
    });
  };

  const changeQuantity = (item: MonthlyItem, quantity: string) => {
    // A rate per kg means nothing per गोण, so a typed price goes when the unit changes.
    const sameUnit = priceUnit(quantity) === priceUnit(item.quantity);
    months.updateItem(month, item.id, sameUnit ? { quantity } : { quantity, price: undefined });
    rememberQuantity(item.marathiName, quantity);
  };

  const changePrice = (item: MonthlyItem, price: number | undefined) => {
    months.updateItem(month, item.id, { price });
    if (price !== undefined && item.catalogItemId) {
      prices.setItemPrice(typedKey(item.catalogItemId, item.quantity), price);
    }
  };

  const saveBill = async (bill: Bill, photos: Blob[]) => {
    setPanel(null);
    months.checkItems(month, new Set(bill.lines.map((line) => line.itemId)));
    // What was really paid replaces older typed prices.
    prices.forget(
      bill.lines.flatMap((line) => {
        const id = items.find((item) => item.id === line.itemId)?.catalogItemId;
        return id ? [typedKey(id, line.quantity)] : [];
      })
    );
    const photoSaved = await billing.addBill(bill, photos);
    setToast({ text: photoSaved ? "Bill saved, prices updated" : "Bill saved, but there was no space for the photo" });
  };

  const confirmed = () => {
    const before = lists[month];
    if (confirm === "clear") months.clearMonth(month);
    if (confirm === "delete") {
      months.deleteMonth(month);
      setMonth(monthKey(new Date()));
    }
    setToast({
      text: confirm === "clear" ? "List cleared" : `${monthName} deleted`,
      action: { label: "Undo", run: () => months.setLists((prev) => ({ ...prev, [month]: before })) },
    });
    setConfirm(null);
  };

  if (!ready) return null;

  return (
    <div className="pb-32 lg:pb-12">
      <Header syncStatus={sync.status} onOpenSettings={() => setPanel("settings")} />
      <MonthSelector
        months={monthKeys}
        selected={month}
        onSelect={setMonth}
        onAdd={(key) => {
          months.createMonth(key);
          setMonth(key);
        }}
      />

      <main className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-12">
        <div>
          <div className="mb-5 flex items-start gap-3">
            <div className="flex-1">
              <h2 className="text-3xl font-extrabold leading-tight sm:text-4xl">{monthName}</h2>
              {items.length > 0 && (
                <p data-testid="progress" className="text-lg text-muted">
                  {boughtCount} of {items.length} bought
                </p>
              )}
            </div>
            <Button
              variant="primary"
              className="hidden lg:inline-flex"
              onClick={() => setPanel("catalog")}
              data-testid="add-items-desktop"
            >
              <Plus className="h-5 w-5" /> Add items
            </Button>
            <Button size="icon" aria-label="Month options" onClick={() => setPanel("month")}>
              <MoreHorizontal className="h-5 w-5" />
            </Button>
          </div>

          {items.length > 0 ? (
            <>
              <div className="mb-6 h-2 overflow-hidden rounded-full bg-raised">
                <div
                  className="h-full rounded-full bg-accent transition-[width] duration-300"
                  style={{ width: `${(boughtCount / items.length) * 100}%` }}
                />
              </div>
              <MonthlyList
                items={items}
                totalOf={totalOf}
                onToggle={(item) => months.updateItem(month, item.id, { checked: !item.checked })}
                onOpen={(item) => setOpenItemId(item.id)}
              />
            </>
          ) : (
            <div data-testid="empty-list" className="rounded-2xl bg-surface px-6 py-10">
              <p className="text-2xl font-bold">यादी अजून रिकामी आहे</p>
              <p className="mt-1 max-w-md text-lg text-muted">
                Nothing on the list for {monthName} yet. Add items from the catalog
                {previous ? ", or start from last time." : "."}
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button variant="primary" onClick={() => setPanel("catalog")}>
                  <Plus className="h-5 w-5" /> Add items
                </Button>
                {previous && (
                  <Button className="bg-raised" onClick={copyPrevious}>
                    <Copy className="h-4 w-4" /> Copy {monthLabel(previous, "short")} ({copyable.length})
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>

        <aside className="mt-8 space-y-4 lg:mt-0">
          <MonthSummary
            costs={costs}
            budget={data.totalBudget}
            onBudget={(budget) => months.setBudget(month, budget)}
            onAddBill={() => setPanel("add-bill")}
            onOpenBills={() => setPanel("bills")}
          />
        </aside>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 lg:hidden">
        <Button
          variant="primary"
          size="lg"
          className="mx-auto flex w-full max-w-md"
          onClick={() => setPanel("catalog")}
          data-testid="add-items"
        >
          <Plus className="h-6 w-6" /> Add items
        </Button>
      </div>

      {panel === "catalog" && (
        <GroceryCatalog
          onClose={() => setPanel(null)}
          monthName={monthName}
          catalog={catalog.items}
          list={items}
          listTotal={costs.estimated}
          priceOf={(item, quantity) =>
            estimateItem({ ...item, name: item.englishName, catalogItemId: item.id, quantity }, priceContext).total
          }
          totalOf={(entry) => totalOf(entry) ?? 0}
          onAdd={addItem}
          onOpenItem={(item) => setOpenItemId(item.id)}
          onRemove={removeItem}
          onSaveItems={catalog.saveItems}
          onDeleteItem={(item) => {
            const undo = catalog.overlay[item.id] ?? item;
            catalog.removeItem(item);
            setToast({
              text: `Deleted ${item.marathiName} from the catalog`,
              action: { label: "Undo", run: () => catalog.saveItems([undo]) },
            });
          }}
          showToast={setToast}
        />
      )}
      {panel === "settings" && (
        <SettingsSheet
          onClose={() => setPanel(null)}
          syncStatus={sync.status}
          syncError={sync.error}
          onSync={sync.syncNow}
        />
      )}
      {panel === "add-bill" && (
        <AddBillSheet
          month={month}
          items={items}
          bills={billing.bills}
          prices={priceContext}
          onClose={() => setPanel(null)}
          onOpenSettings={() => setPanel("settings")}
          onSave={saveBill}
        />
      )}
      {panel === "bills" && (
        <BillHistorySheet
          history={[...new Set([...monthKeys, ...billing.bills.map((bill) => bill.monthKey)])]
            .filter((key) => lists[key]?.items.length || billing.bills.some((bill) => bill.monthKey === key))
            .sort()
            .reverse()
            .map((key) => ({
              month: key,
              costs: monthCosts(key, lists[key]?.items ?? [], billing.bills, priceContext),
            }))}
          bills={billing.bills}
          onClose={() => setPanel(null)}
          onAdd={() => setPanel("add-bill")}
          onDelete={setBillToDelete}
        />
      )}
      <Sheet open={panel === "month"} onClose={() => setPanel(null)} title={monthName} testId="month-options">
        <div className="space-y-2">
          <Button className="w-full" onClick={() => setPanel("add-bill")}>
            <ScanLine className="h-4 w-4" /> Add a bill
          </Button>
          <Button className="w-full" disabled={!items.length} onClick={() => shareList(month, data, totalOf)}>
            <Share2 className="h-4 w-4" /> Share list
          </Button>
          <Button className="w-full" disabled={!copyable.length} onClick={copyPrevious}>
            <Copy className="h-4 w-4" />
            {previous ? `Copy ${copyable.length} missing items from ${monthLabel(previous, "short")}` : "Copy last month"}
          </Button>
          <Button
            className="w-full"
            variant="danger"
            disabled={!items.length}
            onClick={() => {
              setPanel(null);
              setConfirm("clear");
            }}
          >
            <Eraser className="h-4 w-4" /> Clear list
          </Button>
          <Button
            className="w-full"
            variant="danger"
            disabled={!lists[month]}
            onClick={() => {
              setPanel(null);
              setConfirm("delete");
            }}
          >
            <Trash2 className="h-4 w-4" /> Delete month
          </Button>
        </div>
      </Sheet>

      <ItemSheet
        item={openItem}
        estimateOf={estimateOf}
        onClose={() => setOpenItemId(null)}
        onQuantity={changeQuantity}
        onPrice={changePrice}
        onRemove={removeItem}
      />
      <ConfirmDialog
        open={confirm !== null}
        title={confirm === "clear" ? "Clear the list?" : `Delete ${monthName}?`}
        message={
          confirm === "clear"
            ? `All ${items.length} items will be removed from ${monthName}.`
            : "The month, its items and its budget will be removed on every device."
        }
        confirmText={confirm === "clear" ? "Clear list" : "Delete month"}
        onConfirm={confirmed}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={billToDelete !== null}
        title="Delete this bill?"
        message={`The ${billToDelete?.store} bill, its photo and the prices learned from it will be removed.`}
        confirmText="Delete bill"
        onConfirm={() => {
          billing.deleteBill(billToDelete!.id);
          setBillToDelete(null);
        }}
        onCancel={() => setBillToDelete(null)}
      />
      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
}
