import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  AppState,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useApp } from "../lib/state";
import { ApiError, isDraftOwner } from "../lib/api";
import { CoinBalance, errorMessage, requestId } from "../role3/common";
import {
  aquariumItem,
  type AquariumFish,
  type AquariumItem,
  type AquariumPlacement,
  type AquariumSummary,
} from "../../shared/aquarium.mjs";
import { aquariumApi } from "./api";
import { PixelArt } from "./PixelArt";
import { InventoryGrid } from "./InventoryGrid";
import { aquariumPreview } from "./preview";
import { Tank } from "./Tank";
import { AquaButton, Sheet } from "./Controls";
import { A, S } from "./styles";

type Purchase = { itemId: string; requestId: string; attempted: boolean };
export function AquariumScreen({ onOpenAvatar }: { onOpenAvatar: () => void }) {
  const { state, refresh } = useApp();
  const owner = state!.profile.id;
  const { height } = useWindowDimensions();
  const [shopWidth, setShopWidth] = useState(300);
  const [data, setData] = useState<AquariumSummary | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(timeout);
  }, [notice]);
  const lock = useRef(false);
  const [loading, setLoading] = useState(true);
  const [panel, setPanel] = useState<"fish" | "decor" | "details" | null>(null);
  const [tab, setTab] = useState<"shop" | "owned">("shop");
  const [selectedFish, setSelectedFish] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [purchase, setPurchase] = useState<Purchase | null>(null);
  const [draft, setDraft] = useState<{
    version: number;
    placements: AquariumPlacement[];
  } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [feeding, setFeeding] = useState(false);
  const [active, setActive] = useState(AppState.currentState === "active");
  const [reduced, setReduced] = useState(!!state?.profile.reducedMotion);
  const live = useRef(true);
  const feedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const purchaseKey = `aquarium-purchase:${owner}`,
    draftKey = `aquarium-layout:${owner}`;
  const writes = useRef(Promise.resolve());
  const writeDraft = useCallback(
    (value: typeof draft) => {
      writes.current = writes.current
        .catch(() => undefined)
        .then(() =>
          value
            ? AsyncStorage.setItem(draftKey, JSON.stringify(value))
            : AsyncStorage.removeItem(draftKey),
        );
      void writes.current.catch(() => {
        if (live.current)
          setError(
            "The layout is still open, but could not be saved on this device. Keep this page open and save your tank.",
          );
      });
    },
    [draftKey],
  );
  useEffect(() => {
    live.current = true;
    const abort = new AbortController();
    void Promise.all([
      aquariumApi.summary(abort.signal),
      AsyncStorage.getItem(purchaseKey),
      AsyncStorage.getItem(draftKey),
    ])
      .then(([next, p, d]) => {
        if (abort.signal.aborted || !isDraftOwner(owner)) return;
        setData(next);
        if (p) {
          const pending = JSON.parse(p);
          if (pending.itemId && pending.requestId) {
            setPurchase(pending);
            setPanel(
              aquariumItem(pending.itemId)?.kind === "decor" ? "decor" : "fish",
            );
          }
        }
        if (d) {
          const saved = JSON.parse(d);
          if (
            Array.isArray(saved.placements) &&
            Number.isInteger(saved.version)
          ) {
            setDraft(saved);
          }
        }
      })
      .catch((e) => {
        if (!abort.signal.aborted) setError(errorMessage(e));
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => {
      live.current = false;
      abort.abort();
      if (feedTimer.current) clearTimeout(feedTimer.current);
    };
  }, [owner, purchaseKey, draftKey]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (value) =>
      setActive(value === "active"),
    );
    const motion = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (value) => setReduced(value || !!state?.profile.reducedMotion),
    );
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => {
      if (live.current) setReduced(v || !!state?.profile.reducedMotion);
    });
    const visible = () => setActive(document.visibilityState === "visible");
    if (Platform.OS === "web")
      document.addEventListener("visibilitychange", visible);
    return () => {
      sub.remove();
      motion.remove();
      if (Platform.OS === "web")
        document.removeEventListener("visibilitychange", visible);
    };
  }, [state?.profile.reducedMotion]);
  async function run(task: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      if (live.current && isDraftOwner(owner)) setError(errorMessage(e));
    } finally {
      lock.current = false;
      if (live.current) setBusy(false);
    }
  }
  function apply(next: AquariumSummary) {
    if (live.current && isDraftOwner(owner)) setData(next);
  }
  async function reload() {
    await run(async () => {
      const next = await aquariumApi.summary();
      apply(next);
      if (draft) {
        const changed = { ...draft, version: next.version };
        setDraft(changed);
        writeDraft(changed);
      }
      setNotice("Latest tank loaded. Your unsaved arrangement is kept.");
    });
  }
  function changeDraft(next: NonNullable<typeof draft>) {
    setDraft(next);
    writeDraft(next);
  }
  function openShop(kind: "fish" | "decor") {
    setPanel(kind);
    setTab("shop");
    setError("");
  }
  function meet(f: AquariumFish) {
    setSelectedFish(f.id);
    setName(f.name);
    setPanel("details");
    setError("");
  }
  async function confirmPurchase() {
    if (!purchase) return;
    await run(async () => {
      const pending = { ...purchase, attempted: true };
      setPurchase(pending);
      await AsyncStorage.setItem(purchaseKey, JSON.stringify(pending));
      if (!live.current || !isDraftOwner(owner)) return;
      let result;
      try {
        result = await aquariumApi.purchase(pending.itemId, pending.requestId);
      } catch (e) {
        if (e instanceof ApiError && [400, 403, 404, 409].includes(e.status)) {
          await AsyncStorage.removeItem(purchaseKey);
          if (live.current && isDraftOwner(owner))
            setPurchase({ ...pending, attempted: false });
        }
        throw e;
      }
      if (!live.current || !isDraftOwner(owner)) return;
      apply(result.aquarium);
      // Our purchase advances the version but does not change placed decorations.
      // Retain conflict protection if another window changed the saved layout.
      if (
        draft &&
        data &&
        draft.version === data.version &&
        JSON.stringify(result.aquarium.placements) ===
          JSON.stringify(data.placements)
      ) {
        changeDraft({ ...draft, version: result.aquarium.version });
      }
      await AsyncStorage.removeItem(purchaseKey);
      setPurchase(null);
      const item = aquariumItem(pending.itemId)!;
      setNotice(
        item.kind === "fish"
          ? result.aquarium.fish.find((f) => f.id === result.instanceId)
              ?.visible
            ? `${item.name} has joined your aquarium.`
            : `${item.name} is in your collection. Your tank is full.`
          : `${item.name} is ready in My items.`,
      );
      if (item.kind === "decor") setTab("owned");
      // The Home and shell Coin components read this same server-backed state.
      await refresh();
    });
  }
  async function feed() {
    await run(async () => {
      const result = await aquariumApi.feed();
      apply(result.aquarium);
      if (result.fed) {
        setFeeding(true);
        setNotice("Dinner is served. Your fish are feeling at home.");
        if (feedTimer.current) clearTimeout(feedTimer.current);
        feedTimer.current = setTimeout(() => {
          if (live.current) setFeeding(false);
        }, 5000);
      } else
        setNotice(
          "Your fish are still full. Feeding is available every 6 hours.",
        );
    });
  }
  function beginDecorating() {
    if (!data) return;
    if (!draft)
      changeDraft({
        version: data.version,
        placements: data.placements.map((p) => ({ ...p })),
      });
    setPanel("decor");
    setTab("owned");
  }
  function place(id: string) {
    if (!data) return;
    const d = draft || { version: data.version, placements: data.placements };
    if (d.placements.length >= 30) {
      setError("You can display up to 30 decorations. Put one away first.");
      return;
    }
    if (!d.placements.some((p) => p.id === id))
      changeDraft({
        ...d,
        placements: [
          ...d.placements,
          { id, x: 0.45, y: 0.8, flipped: false, layer: 1 },
        ],
      });
    setSelected(id);
    setPanel(null);
  }
  const editPlacement = (p: AquariumPlacement) => {
    if (draft)
      changeDraft({
        ...draft,
        placements: draft.placements.map((v) => (v.id === p.id ? p : v)),
      });
  };
  async function saveLayout() {
    if (!draft) return;
    await run(async () => {
      const saved = await aquariumApi.layout(draft.version, draft.placements);
      apply(saved);
      setDraft(null);
      writeDraft(null);
      await writes.current;
      setSelected(null);
      setNotice("");
    });
  }
  async function updateFish(visible: boolean) {
    if (!data || !selectedFish) return;
    await run(async () => {
      apply(await aquariumApi.fish(data.version, selectedFish, name, visible));
      setPanel(null);
      setNotice(
        visible
          ? "Fish details saved."
          : "Your fish is safe in your collection.",
      );
    });
  }
  const fish = data?.fish.find((f) => f.id === selectedFish);
  const chosen = draft?.placements.find((p) => p.id === selected);
  const item = purchase ? aquariumItem(purchase.itemId) : null;
  const errors = error ? (
    <View style={{ gap: 8 }}>
      <Text accessibilityRole="alert" style={S.error}>
        {error}
      </Text>
      {data && (
        <AquaButton
          label={draft ? "Refresh and keep layout" : "Refresh aquarium"}
          onPress={() => void reload()}
          disabled={busy}
        />
      )}
    </View>
  ) : null;
  if (!data)
    return (
      <View
        style={[S.page, { padding: 30, justifyContent: "center", gap: 20 }]}
      >
        <Text style={S.title}>Your aquarium</Text>
        {loading ? (
          <ActivityIndicator color={A.accent} />
        ) : (
          <>
            <Text style={S.error}>{error}</Text>
            <AquaButton
              label="Try again"
              onPress={() => void reload()}
              busy={busy}
            />
          </>
        )}
      </View>
    );
  const displayData = !draft ? aquariumPreview(data) : data;
  const shopCellWidth = Math.floor((shopWidth - 20) / 3);
  const card = (entry: AquariumItem) => (
    <Pressable
      key={entry.id}
      accessibilityRole="button"
      accessibilityLabel={`View ${entry.name}`}
      disabled={busy}
      onPress={() =>
        setPurchase({
          itemId: entry.id,
          requestId: requestId(),
          attempted: false,
        })
      }
      style={({ pressed }) => ({
        width: shopCellWidth,
        height: 156,
        padding: 4,
        borderWidth: 2,
        borderColor: pressed ? A.accent : "#507893",
        backgroundColor: pressed ? "#123a48" : "#0b2135",
        alignItems: "center",
        justifyContent: "center",
        gap: 4,
        opacity: busy ? 0.5 : 1,
      })}
    >
      <PixelArt
        item={entry}
        width={Math.max(44, shopCellWidth - 12)}
        height={80}
      />
      <Text
        numberOfLines={2}
        style={[
          S.label,
          { fontSize: 12, lineHeight: 15, height: 30, textAlign: "center" },
        ]}
      >
        {entry.name}
      </Text>
      <Text style={[S.small, { color: A.accent, fontSize: 11 }]}>
        {entry.price} Coins
      </Text>
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: -2,
          bottom: -2,
          width: 7,
          height: 7,
          backgroundColor: A.water,
          borderTopWidth: 2,
          borderRightWidth: 2,
          borderColor: "#507893",
        }}
      />
    </Pressable>
  );
  return (
    <View
      testID="aquarium-screen"
      style={[S.page, { minHeight: Math.max(500, height - 64) }]}
    >
      <View style={S.header}>
        <View style={S.between}>
          <Text style={S.brand}>BRIDGINGMINDS</Text>
          <CoinBalance value={data.coins} />
        </View>
        <View style={[S.tabs, { flexWrap: "wrap" }]}>
          <AquaButton
            small
            label="Avatar"
            onPress={onOpenAvatar}
            disabled={busy || !!draft}
          />
          <AquaButton small label="Aquarium" selected onPress={() => {}} />
        </View>
        <View style={S.between}>
          <View style={{ gap: 4, flex: 1 }}>
            <Text accessibilityRole="header" style={S.title}>
              Your aquarium
            </Text>
            <Text style={S.text}>
              {draft
                ? "Make a little space your own."
                : "A little world, grown by you."}
            </Text>
          </View>
        </View>
      </View>
      <Tank
        data={displayData}
        placements={draft?.placements || displayData.placements}
        active={active && !reduced && !panel}
        feeding={feeding && !reduced}
        editing={!!draft && !busy}
        selected={selected}
        onFish={(fish) => {
          if (fish.id.startsWith("preview:")) {
            setPanel("fish");
            setTab("shop");
          } else meet(fish);
        }}
        onSelect={setSelected}
        onPlacement={editPlacement}
      />
      {notice ? (
        <Text accessibilityLiveRegion="polite" style={S.note}>
          {notice}
        </Text>
      ) : null}
      {!panel && errors && (
        <View style={{ paddingHorizontal: 20 }}>{errors}</View>
      )}
      <View style={S.actions}>
        {draft ? (
          <>
            {chosen && (
              <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
                <AquaButton
                  disabled={busy}
                  label="Move left"
                  icon="arrow-left"
                  onPress={() =>
                    editPlacement({
                      ...chosen,
                      x: Math.max(0, chosen.x - 0.04),
                    })
                  }
                />
                <AquaButton
                  disabled={busy}
                  label="Move right"
                  icon="arrow-right"
                  onPress={() =>
                    editPlacement({
                      ...chosen,
                      x: Math.min(1, chosen.x + 0.04),
                    })
                  }
                />
                <AquaButton
                  disabled={busy}
                  label="Move up"
                  icon="arrow-up"
                  onPress={() =>
                    editPlacement({
                      ...chosen,
                      y: Math.max(0, chosen.y - 0.04),
                    })
                  }
                />
                <AquaButton
                  disabled={busy}
                  label="Move down"
                  icon="arrow-down"
                  onPress={() =>
                    editPlacement({
                      ...chosen,
                      y: Math.min(1, chosen.y + 0.04),
                    })
                  }
                />
                <AquaButton
                  disabled={busy}
                  label="Flip"
                  icon="repeat"
                  onPress={() =>
                    editPlacement({ ...chosen, flipped: !chosen.flipped })
                  }
                />
                <AquaButton
                  disabled={busy}
                  label="Bring forward"
                  onPress={() =>
                    editPlacement({
                      ...chosen,
                      layer: Math.min(20, chosen.layer + 1),
                    })
                  }
                />
                <AquaButton
                  disabled={busy}
                  label="Send backward"
                  onPress={() =>
                    editPlacement({
                      ...chosen,
                      layer: Math.max(0, chosen.layer - 1),
                    })
                  }
                />
                <AquaButton
                  disabled={busy}
                  label="Put away"
                  onPress={() => {
                    changeDraft({
                      ...draft,
                      placements: draft.placements.filter(
                        (p) => p.id !== chosen.id,
                      ),
                    });
                    setSelected(null);
                  }}
                />
              </ScrollView>
            )}
            <View style={S.row}>
              <AquaButton
                compact
                label="My items"
                icon="grid"
                onPress={() => {
                  setPanel("decor");
                  setTab("owned");
                }}
                disabled={busy}
              />
              <AquaButton
                compact
                icon="check"
                label="Save tank"
                primary
                onPress={() => void saveLayout()}
                busy={busy}
              />
              <AquaButton
                compact
                icon="x"
                label="Cancel changes"
                onPress={() => {
                  setDraft(null);
                  writeDraft(null);
                  setSelected(null);
                  setNotice("Changes cancelled. Your owned items are kept.");
                }}
                disabled={busy}
              />
            </View>
          </>
        ) : (
          <View
            style={[
              S.row,
              { justifyContent: "center", flexWrap: "nowrap", gap: 16 },
            ]}
          >
            <View>
              <AquaButton
                compact
                label="Fish shop"
                icon="shopping-bag"
                onPress={() => openShop("fish")}
                disabled={busy}
              />
            </View>
            <View>
              <AquaButton
                compact
                label="Feed"
                icon="sun"
                onPress={() => void feed()}
                busy={busy}
              />
            </View>
            <View>
              <AquaButton
                compact
                label="My items"
                icon="grid"
                onPress={beginDecorating}
                disabled={busy}
              />
            </View>
          </View>
        )}
      </View>
      {panel && (
        <Sheet
          title={
            purchase
              ? "Your next addition"
              : panel === "details"
                ? fish?.name || "Your fish"
                : tab === "owned"
                  ? "My items"
                  : panel === "decor"
                    ? "Decoration shop"
                    : "Fish shop"
          }
          onClose={() => {
            if (purchase?.attempted) {
              setNotice(
                "Your pending purchase is saved. Reopen the shop to retry safely.",
              );
              setPanel(null);
            } else {
              setPurchase(null);
              setPanel(null);
            }
          }}
          busy={busy}
        >
          {errors}
          {purchase && item ? (
            <>
              <View style={[S.art, { height: 150 }]}>
                <PixelArt item={item} width={200} height={140} />
              </View>
              <Text style={S.h2}>{item.name}</Text>
              <Text style={S.text}>{item.description}</Text>
              <Text style={S.label}>
                {item.price} Coins · {item.rarity}
              </Text>
              <CoinBalance value={data.coins} />
              <Text style={S.text}>
                {data.coins >= item.price
                  ? `Balance after purchase: ${data.coins - item.price} Coins`
                  : `You need ${item.price - data.coins} more Coins. Practise to earn more.`}
              </Text>
              <AquaButton
                label={
                  purchase.attempted
                    ? "Retry purchase safely"
                    : `Buy for ${item.price} Coins`
                }
                primary
                busy={busy}
                disabled={!purchase.attempted && data.coins < item.price}
                onPress={() => void confirmPurchase()}
              />
              {!purchase.attempted && (
                <AquaButton
                  label="Back to shop"
                  onPress={() => setPurchase(null)}
                />
              )}
              {purchase.attempted && (
                <Text style={S.small}>
                  If the first request succeeded, retrying retrieves that
                  purchase without charging again.
                </Text>
              )}
            </>
          ) : panel === "details" && fish ? (
            <>
              <View style={S.art}>
                <PixelArt
                  item={aquariumItem(fish.itemId)!}
                  width={150}
                  height={100}
                />
              </View>
              <Text style={S.text}>
                {aquariumItem(fish.itemId)!.name} · {data.wellbeing}
              </Text>
              <Text style={S.label}>Name</Text>
              <TextInput
                accessibilityLabel="Fish name"
                value={name}
                maxLength={24}
                onChangeText={setName}
                style={S.input}
                editable={!busy}
              />
              <Text style={S.label}>Growth · Stage {fish.stage} of 4</Text>
              <View
                accessibilityRole="progressbar"
                accessibilityLabel="Fish growth"
                accessibilityValue={{
                  min: 0,
                  max: 15,
                  now: Math.min(15, fish.completions),
                }}
                style={{
                  height: 7,
                  borderRadius: 4,
                  backgroundColor: A.line,
                  overflow: "hidden",
                }}
              >
                <View
                  style={{
                    height: 7,
                    width: `${Math.min(100, (fish.completions / 15) * 100)}%`,
                    backgroundColor: A.accent,
                  }}
                />
              </View>
              <Text style={S.text}>
                {fish.stage === 4
                  ? "Fully grown. Keep making this world your own."
                  : `${5 - (fish.completions % 5)} eligible practices until the next stage. Feeding is free and does not award growth.`}
              </Text>
              <AquaButton
                label="Save name"
                primary
                busy={busy}
                disabled={!name.trim()}
                onPress={() => void updateFish(fish.visible)}
              />
              <AquaButton
                label={fish.visible ? "Move to collection" : "Place in tank"}
                disabled={busy || !name.trim()}
                onPress={() => void updateFish(!fish.visible)}
              />
            </>
          ) : (
            <>
              {tab === "owned" ? (
                <InventoryGrid
                  data={data}
                  kind={panel === "decor" ? "decor" : "fish"}
                  placements={draft?.placements || data.placements}
                  busy={busy}
                  onKind={(kind) => setPanel(kind)}
                  onPlace={place}
                  onFish={meet}
                  onShop={() => setTab("shop")}
                />
              ) : (
                <>
                  <AquaButton
                    label="My items"
                    icon="grid"
                    onPress={() => setTab("owned")}
                  />
                  <View
                    onLayout={(event) =>
                      setShopWidth(event.nativeEvent.layout.width)
                    }
                    style={[S.grid, { gap: 10 }]}
                  >
                    {data.catalog
                      .filter(
                        (i) =>
                          i.kind === (panel === "decor" ? "decor" : "fish"),
                      )
                      .map((i) => card(i))}
                  </View>
                </>
              )}
            </>
          )}
        </Sheet>
      )}
    </View>
  );
}
