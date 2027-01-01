"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, Eraser, MoreHorizontal, Plus, ScanLine, Share2, Trash2 } from "lucide-react";
import { GroceryItem, MonthlyItem, TotalOf } from "@/types";
import { useAuth } from "@/hooks/useAuth";
import { useBills } from "@/hooks/useBills";
import { useCatalog } from "@/hooks/useCatalog";
import { useCloudSync } from "@/hooks/useCloudSync";
import { useItemPrices } from "@/hooks/useItemPrices";
import { useMonthlyLists } from "@/hooks/useMonthlyLists";
import { Role, useRole } from "@/hooks/useRole";
import { setFamilyRows } from "@/hooks/useDataSync";
import { useToday } from "@/hooks/useToday";
import { listMonthKey, monthKey, monthLabel } from "@/lib/months";
import { Bill, PriceContext, estimateItem, monthCosts, typedKey } from "@/lib/pricing/bills";
import { MARKET_UPDATED } from "@/lib/pricing/market";
import { priceUnit } from "@/lib/pricing/line-total";
import { rememberQuantity } from "@/lib/quantities";
import { shareList } from "@/lib/share-list";
import { formatRupees } from "@/lib/utils";
import AddBillSheet from "@/components/billing/AddBillSheet";
import BillHistorySheet from "@/components/billing/BillHistorySheet";
import ConfirmDialog from "@/components/ConfirmDialog";
import GroceryCatalog from "@/components/GroceryCatalog";
import Header from "@/components/Header";
import ItemSheet from "@/components/ItemSheet";
import FamilyScreen, { UnreachableScreen } from "@/components/FamilyScreen";
import LoginScreen from "@/components/LoginScreen";
import { Logo } from "@/components/Logo";
import MonthlyList from "@/components/MonthlyList";
import MonthSelector from "@/components/MonthSelector";
import MonthSummary from "@/components/MonthSummary";
import PriceUpdateSheet from "@/components/PriceUpdateSheet";
import RoleScreen from "@/components/RoleScreen";
import ShopperView, { ShopperTab } from "@/components/ShopperView";
import SettingsSheet from "@/components/SettingsSheet";
import Toast, { ToastMessage } from "@/components/Toast";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";

export default function HomePage() {
  const { status, family } = useAuth();
  const [role, setRole, roleLoaded] = useRole();
  const [switching, setSwitching] = useState(false);
  const open = status === "ready" || status === "local";

  // Signing out also forgets the role, so the next person chooses again.
  useEffect(() => {
    if (status === "loading" || open) return;
    setRole(null);
    setSwitching(false);
  }, [status, open, setRole]);

  if (status === "loading" || !roleLoaded) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center">
        <Logo className="h-24 w-24" />
      </div>
    );
  }
  if (status === "signed-out") return <LoginScreen />;
  if (status === "no-family") return <FamilyScreen />;
  if (status === "unreachable") return <UnreachableScreen />;
  return (
    <>
      {(!role || switching) && (
        <RoleScreen
          onChoose={(next) => {
            setRole(next);
            setSwitching(false);
            window.scrollTo(0, 0);
          }}
        />
      )}
      {/* Stays mounted while switching, so a sync that is running can finish. Keyed by family,
          so nothing from one family's lists carries over to another's. */}
      {role && (
        <Basket
          key={family?.id ?? "device"}
          familyId={family?.id}
          role={role}
          hidden={switching}
          onSwitchRole={() => setSwitching(true)}
        />
      )}
    </>
  );
}

const newId = () => Date.now() + Math.random();

interface BasketProps {
  /** Whose rows to sync. Without one the list stays on this device. */
  familyId?: string;
  role: Role;
  hidden: boolean;
  onSwitchRole: () => void;
}

function Basket({ familyId, role, hidden, onSwitchRole }: BasketProps) {
  if (familyId) setFamilyRows(familyId);
  const shopping = role === "shopper";
  // The month someone picked, or null to follow the calendar. Both roles share it.
  const [chosenMonth, setMonth] = useState<string | null>(null);
  const [tab, setTab] = useState<ShopperTab>("buy");
  const [panel, setPanel] = useState<"catalog" | "settings" | "price-update" | "month" | "add-bill" | "bills" | null>(null);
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

  const busy = panel !== null || openItemId !== null || confirm !== null || billToDelete !== null;
  const today = useToday(busy, () => setMonth(null));
  const thisMonth = monthKey(today);
  const listMonth = listMonthKey(today);
  const month = chosenMonth ?? listMonth;

  const monthKeys = useMemo(
    () => [...new Set([...Object.keys(lists), month, thisMonth, listMonth])].sort().reverse(),
    [lists, month, thisMonth, listMonth]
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

  const applyMarketPrices = (found: Record<string, number>, count: number) => {
    const next = { ...found, [MARKET_UPDATED]: Date.now() };
    const before = prices.prices;
    prices.setPrices((prev) => ({ ...prev, ...next }));
    setPanel(null);
    setToast({
      text: `Updated ${count} ${count === 1 ? "price" : "prices"}`,
      action: {
        label: "Undo",
        run: () =>
          prices.setPrices((prev) => {
            const restored = { ...prev };
            for (const key of Object.keys(next)) {
              if (key in before) restored[key] = before[key];
              else delete restored[key];
            }
            return restored;
          }),
      },
    });
  };

  const toggleInCart = (item: MonthlyItem) => {
    const set = (checked: boolean) => months.updateItem(month, item.id, { checked });
    set(!item.checked);
    setToast({
      text: item.checked ? `${item.marathiName} put back` : `${item.marathiName} is in the cart`,
      action: { label: "Undo", run: () => set(item.checked) },
    });
  };

  const saveBill = async (bill: Bill, photos: Blob[]) => {
    setPanel(null);
    setTab("bills");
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
      setMonth(null);
    }
    setToast({
      text: confirm === "clear" ? "List cleared" : `${monthName} deleted`,
      action: { label: "Undo", run: () => months.setLists((prev) => ({ ...prev, [month]: before })) },
    });
    setConfirm(null);
  };

  if (!ready || hidden) return null;

  const summary = (
    <MonthSummary
      role={role}
      costs={costs}
      budget={data.totalBudget}
      onBudget={(budget) => months.setBudget(month, budget)}
      onAddBill={() => setPanel("add-bill")}
      onOpenBills={() => setPanel("bills")}
    />
  );

  return (
    <div data-testid={`${role}-view`} className="animate-fade-in pb-32 lg:pb-12">
      <Header
        syncStatus={sync.status}
        onOpenSettings={() => setPanel("settings")}
        role={role}
        onSwitchRole={() => {
          setTab("buy");
          onSwitchRole();
        }}
      />
      {shopping ? (
        <ShopperView
          tab={tab}
          onTab={setTab}
          months={monthKeys}
          month={month}
          previous={previous}
          onMonth={setMonth}
          onMonthOptions={() => setPanel("month")}
          items={items}
          totalOf={totalOf}
          isPaid={(item) => costs.paidByItem.has(item.id)}
          cartTotal={costs.boughtWithoutBill}
          onToggle={toggleInCart}
          onOpen={(item) => setOpenItemId(item.id)}
          onScanBill={() => setPanel("add-bill")}
          summary={summary}
        />
      ) : (
        <>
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
              {summary}
            </aside>
          </main>

          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 lg:hidden">
            <div className="mx-auto flex max-w-md items-center gap-4">
              <p className="min-w-0 flex-1 leading-tight">
                <span className="block text-muted">Approx total</span>
                <span data-testid="bar-total" className="block text-2xl font-extrabold leading-tight">
                  {formatRupees(costs.estimated)}
                </span>
              </p>
              <Button variant="primary" size="lg" onClick={() => setPanel("catalog")} data-testid="add-items">
                <Plus className="h-6 w-6" /> Add items
              </Button>
            </div>
          </div>
        </>
      )}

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
          pricesUpdated={prices.prices[MARKET_UPDATED]}
          onUpdatePrices={() => setPanel("price-update")}
        />
      )}
      {panel === "price-update" && (
        <PriceUpdateSheet
          catalog={catalog.items}
          prices={priceContext}
          onClose={() => setPanel(null)}
          onApply={applyMarketPrices}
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
          {shopping && (
            <Button className="w-full" onClick={() => setPanel("catalog")}>
              <Plus className="h-4 w-4" /> Add items
            </Button>
          )}
          <Button className="w-full" disabled={!items.length} onClick={() => shareList(month, data, totalOf)}>
            <Share2 className="h-4 w-4" /> Share list
          </Button>
          {!shopping && (
            <>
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
            </>
          )}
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
