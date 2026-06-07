import { useCallback, useMemo, useState } from "react";
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, Modal, ScrollView, Alert, Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { api } from "@/src/api";
import { colors, radii, shadow, spacing } from "@/src/theme";

type Product = { id: string; name: string; code: string; stock: number; sale_price: number; cost_price: number };
type Customer = { id: string; name: string; whatsapp?: string };
type CartItem = { product_id: string; name: string; quantity: number; unit_price: number; subtotal: number; stock: number };
type Sale = { id: string; items: any[]; subtotal: number; discount: number; total: number; created_at: string; customer_name?: string };

const fmt = (v: number) => `R$ ${v.toFixed(2).replace(".", ",")}`;

export default function SalesScreen() {
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [query, setQuery] = useState("");
  const [discount, setDiscount] = useState("0");
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<Sale[]>([]);
  const [showCustomerPicker, setShowCustomerPicker] = useState(false);

  const load = useCallback(async () => {
    try {
      const [p, c] = await Promise.all([api<Product[]>("/products"), api<Customer[]>("/customers")]);
      setProducts(p); setCustomers(c);
    } catch (e) { console.log(e); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const filteredProducts = useMemo(() => {
    const q = query.toLowerCase();
    return products.filter(p => p.stock > 0 && (!q || p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q)));
  }, [products, query]);

  const subtotal = cart.reduce((s, i) => s + i.subtotal, 0);
  const discountVal = parseFloat(discount.replace(",", ".")) || 0;
  const total = Math.max(0, subtotal - discountVal);

  const addToCart = (p: Product) => {
    const existing = cart.find(c => c.product_id === p.id);
    if (existing) {
      if (existing.quantity >= p.stock) { Alert.alert("Estoque", "Quantidade máxima atingida"); return; }
      setCart(cart.map(c => c.product_id === p.id ? { ...c, quantity: c.quantity + 1, subtotal: (c.quantity + 1) * c.unit_price } : c));
    } else {
      setCart([...cart, { product_id: p.id, name: p.name, quantity: 1, unit_price: p.sale_price, subtotal: p.sale_price, stock: p.stock }]);
    }
  };

  const changeQty = (id: string, delta: number) => {
    setCart(cart.map(c => {
      if (c.product_id !== id) return c;
      const nq = c.quantity + delta;
      if (nq <= 0) return c;
      if (nq > c.stock) { Alert.alert("Estoque", "Quantidade máxima atingida"); return c; }
      return { ...c, quantity: nq, subtotal: nq * c.unit_price };
    }).filter(c => c.quantity > 0));
  };

  const removeItem = (id: string) => setCart(cart.filter(c => c.product_id !== id));

  const finalize = async () => {
    if (cart.length === 0) { Alert.alert("Carrinho", "Adicione produtos"); return; }
    try {
      const sale = await api<Sale>("/sales", { method: "POST", body: {
        items: cart.map(c => ({ product_id: c.product_id, name: c.name, quantity: c.quantity, unit_price: c.unit_price, subtotal: c.subtotal })),
        customer_id: selectedCustomer?.id,
        customer_name: selectedCustomer?.name,
        discount: discountVal,
      }});
      Alert.alert("Sucesso ✨", `Venda registrada: ${fmt(sale.total)}`, [
        { text: "Compartilhar recibo", onPress: () => shareReceipt(sale, cart, selectedCustomer) },
        { text: "OK" },
      ]);
      setCart([]); setDiscount("0"); setSelectedCustomer(null);
      load();
    } catch (e: any) { Alert.alert("Erro", e?.message || "Falha ao finalizar"); }
  };

  const shareReceipt = async (sale: Sale, items: CartItem[], cust: Customer | null) => {
    const itemsHtml = items.map(i => `<tr><td>${i.name}</td><td>${i.quantity}x</td><td style="text-align:right">${fmt(i.subtotal)}</td></tr>`).join("");
    const html = `
      <html><head><meta charset="utf-8"><style>
        body{font-family:Helvetica;padding:16px;color:#2D3748}
        h1{color:#FF9AA2;text-align:center;margin:0 0 8px}
        .meta{text-align:center;color:#718096;font-size:12px;margin-bottom:16px}
        table{width:100%;border-collapse:collapse;font-size:13px}
        td{padding:6px 0;border-bottom:1px dashed #E2E8F0}
        .tot{font-size:18px;font-weight:bold;color:#FF9AA2;text-align:right;margin-top:12px}
      </style></head><body>
      <h1>🛍️ Loja Infantil</h1>
      <div class="meta">${new Date(sale.created_at).toLocaleString("pt-BR")}<br/>Recibo #${sale.id.slice(0,8)}${cust ? "<br/>Cliente: "+cust.name : ""}</div>
      <table>${itemsHtml}</table>
      <p style="text-align:right">Subtotal: ${fmt(sale.subtotal)}</p>
      ${sale.discount > 0 ? `<p style="text-align:right">Desconto: -${fmt(sale.discount)}</p>` : ""}
      <div class="tot">TOTAL: ${fmt(sale.total)}</div>
      <p style="text-align:center;margin-top:24px;color:#718096">Obrigado pela preferência 💖</p>
      </body></html>`;
    try {
      const { uri } = await Print.printToFileAsync({ html });
      if (Platform.OS === "web") return;
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri);
    } catch (e) { console.log("share err", e); }
  };

  const openHistory = async () => {
    try {
      const data = await api<Sale[]>("/sales?limit=50");
      setHistory(data);
      setShowHistory(true);
    } catch (e) { console.log(e); }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Vendas</Text>
          <Text style={styles.subtitle}>Adicione produtos ao carrinho</Text>
        </View>
        <TouchableOpacity testID="open-history" onPress={openHistory} style={styles.iconBtn}>
          <Ionicons name="time-outline" size={22} color={colors.primary} />
        </TouchableOpacity>
      </View>

      <View style={styles.searchRow}>
        <Ionicons name="search" size={18} color={colors.textSecondary} />
        <TextInput
          testID="sales-search"
          style={styles.search}
          placeholder="Buscar produto ou código"
          placeholderTextColor={colors.textSecondary}
          value={query}
          onChangeText={setQuery}
        />
      </View>

      <Text style={styles.sectionLabel}>Produtos disponíveis</Text>
      <FlatList
        horizontal
        data={filteredProducts}
        keyExtractor={i => i.id}
        contentContainerStyle={{ paddingHorizontal: spacing.md, gap: 10 }}
        showsHorizontalScrollIndicator={false}
        style={{ maxHeight: 140 }}
        renderItem={({ item }) => (
          <TouchableOpacity testID={`add-${item.code}`} onPress={() => addToCart(item)} style={styles.prodCard}>
            <View style={styles.prodIcon}><Ionicons name="pricetag" size={20} color="#fff" /></View>
            <Text numberOfLines={2} style={styles.prodName}>{item.name}</Text>
            <Text style={styles.prodPrice}>{fmt(item.sale_price)}</Text>
            <Text style={styles.prodStock}>{item.stock} un</Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={<Text style={{ color: colors.textSecondary, padding: 16 }}>Nenhum produto</Text>}
      />

      <Text style={styles.sectionLabel}>Carrinho ({cart.length})</Text>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: spacing.md, paddingBottom: 20 }}>
        {cart.length === 0 ? (
          <Text style={styles.empty}>Carrinho vazio</Text>
        ) : (
          cart.map(item => (
            <View key={item.product_id} style={styles.cartItem}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cartName} numberOfLines={1}>{item.name}</Text>
                <Text style={styles.cartPrice}>{fmt(item.unit_price)} x {item.quantity}</Text>
              </View>
              <View style={styles.qtyBox}>
                <TouchableOpacity onPress={() => changeQty(item.product_id, -1)} style={styles.qtyBtn}><Ionicons name="remove" size={14} color={colors.primary} /></TouchableOpacity>
                <Text style={styles.qtyText}>{item.quantity}</Text>
                <TouchableOpacity onPress={() => changeQty(item.product_id, 1)} style={styles.qtyBtn}><Ionicons name="add" size={14} color={colors.primary} /></TouchableOpacity>
              </View>
              <Text style={styles.cartSub}>{fmt(item.subtotal)}</Text>
              <TouchableOpacity onPress={() => removeItem(item.product_id)}><Ionicons name="close-circle" size={20} color={colors.error} /></TouchableOpacity>
            </View>
          ))
        )}

        {cart.length > 0 && (
          <View style={styles.summary}>
            <TouchableOpacity testID="select-customer" style={styles.row} onPress={() => setShowCustomerPicker(true)}>
              <Ionicons name="person-outline" size={18} color={colors.primary} />
              <Text style={{ flex: 1, marginLeft: 8, color: colors.textPrimary }}>{selectedCustomer ? selectedCustomer.name : "Selecionar cliente (opcional)"}</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
            </TouchableOpacity>
            <View style={[styles.row, { marginTop: 8 }]}>
              <Text style={{ flex: 1, color: colors.textPrimary }}>Desconto (R$)</Text>
              <TextInput
                testID="discount-input"
                style={styles.discountInput} value={discount} onChangeText={setDiscount} keyboardType="decimal-pad"
                placeholderTextColor={colors.textSecondary}
              />
            </View>
            <View style={styles.totLine}><Text style={styles.totLabel}>Subtotal</Text><Text style={styles.totVal}>{fmt(subtotal)}</Text></View>
            <View style={styles.totLine}><Text style={styles.totLabel}>Desconto</Text><Text style={styles.totVal}>- {fmt(discountVal)}</Text></View>
            <View style={[styles.totLine, { marginTop: 4 }]}><Text style={[styles.totLabel, { fontSize: 18, fontWeight: "800" }]}>TOTAL</Text><Text testID="cart-total" style={[styles.totVal, { fontSize: 22, fontWeight: "800", color: colors.primary }]}>{fmt(total)}</Text></View>
            <TouchableOpacity testID="finalize-sale" style={styles.finalizeBtn} onPress={finalize}>
              <Ionicons name="checkmark-circle" size={20} color="#fff" />
              <Text style={styles.finalizeBtnText}>Finalizar Venda</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      <Modal visible={showCustomerPicker} animationType="slide" transparent onRequestClose={() => setShowCustomerPicker(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Escolher cliente</Text>
            <TouchableOpacity onPress={() => { setSelectedCustomer(null); setShowCustomerPicker(false); }}>
              <Text style={styles.clearC}>Sem cliente</Text>
            </TouchableOpacity>
            <FlatList data={customers} keyExtractor={c => c.id} renderItem={({ item }) => (
              <TouchableOpacity style={styles.custOpt} onPress={() => { setSelectedCustomer(item); setShowCustomerPicker(false); }}>
                <Ionicons name="person-circle" size={28} color={colors.primary} />
                <Text style={{ marginLeft: 8, color: colors.textPrimary, fontSize: 15 }}>{item.name}</Text>
              </TouchableOpacity>
            )} />
            <TouchableOpacity onPress={() => setShowCustomerPicker(false)} style={styles.closeBtn}><Text style={styles.closeBtnText}>Fechar</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showHistory} animationType="slide" onRequestClose={() => setShowHistory(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={["top", "bottom"]}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setShowHistory(false)}><Ionicons name="close" size={26} color={colors.textPrimary} /></TouchableOpacity>
            <Text style={styles.modalTitle}>Histórico de Vendas</Text>
            <View style={{ width: 26 }} />
          </View>
          <FlatList
            data={history} keyExtractor={s => s.id}
            contentContainerStyle={{ padding: spacing.md }}
            renderItem={({ item }) => (
              <View style={styles.histCard}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: "700", color: colors.textPrimary }}>#{item.id.slice(0, 8)}</Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{new Date(item.created_at).toLocaleString("pt-BR")}</Text>
                  {item.customer_name && <Text style={{ color: colors.textSecondary, fontSize: 12 }}>Cliente: {item.customer_name}</Text>}
                  <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{item.items.length} itens</Text>
                </View>
                <Text style={{ fontWeight: "800", color: colors.primary, fontSize: 16 }}>{fmt(item.total)}</Text>
              </View>
            )}
            ListEmptyComponent={<Text style={styles.empty}>Nenhuma venda</Text>}
          />
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { padding: spacing.md, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 24, fontWeight: "800", color: colors.textPrimary },
  subtitle: { color: colors.textSecondary, fontSize: 13 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", ...shadow },
  searchRow: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", marginHorizontal: spacing.md, padding: 10, borderRadius: radii.full, ...shadow, gap: 8 },
  search: { flex: 1, fontSize: 15, color: colors.textPrimary },
  sectionLabel: { fontSize: 13, fontWeight: "700", color: colors.textSecondary, marginTop: spacing.md, marginHorizontal: spacing.md, textTransform: "uppercase" },
  prodCard: { width: 120, backgroundColor: "#fff", padding: 10, borderRadius: radii.md, ...shadow },
  prodIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", marginBottom: 6 },
  prodName: { fontSize: 12, fontWeight: "600", color: colors.textPrimary, minHeight: 28 },
  prodPrice: { fontSize: 14, fontWeight: "800", color: colors.primary, marginTop: 4 },
  prodStock: { fontSize: 10, color: colors.textSecondary },
  empty: { textAlign: "center", color: colors.textSecondary, padding: 40 },
  cartItem: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", padding: 10, borderRadius: radii.md, marginTop: 8, gap: 8, ...shadow },
  cartName: { fontWeight: "600", color: colors.textPrimary, fontSize: 13 },
  cartPrice: { fontSize: 11, color: colors.textSecondary },
  qtyBox: { flexDirection: "row", alignItems: "center", backgroundColor: colors.background, borderRadius: radii.full, padding: 4 },
  qtyBtn: { width: 22, height: 22, borderRadius: 11, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  qtyText: { paddingHorizontal: 8, fontWeight: "700", color: colors.textPrimary },
  cartSub: { fontWeight: "700", color: colors.primary, minWidth: 60, textAlign: "right" },
  summary: { backgroundColor: "#fff", padding: spacing.md, borderRadius: radii.lg, marginTop: spacing.md, ...shadow },
  row: { flexDirection: "row", alignItems: "center" },
  discountInput: { backgroundColor: colors.background, padding: 8, borderRadius: radii.sm, width: 100, textAlign: "right", color: colors.textPrimary },
  totLine: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 6 },
  totLabel: { color: colors.textSecondary, fontSize: 14 },
  totVal: { color: colors.textPrimary, fontWeight: "600" },
  finalizeBtn: { backgroundColor: colors.primary, paddingVertical: 14, borderRadius: radii.full, alignItems: "center", marginTop: spacing.md, flexDirection: "row", justifyContent: "center", gap: 6 },
  finalizeBtnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalSheet: { backgroundColor: "#fff", padding: spacing.md, borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, maxHeight: "80%" },
  modalTitle: { fontSize: 18, fontWeight: "700", color: colors.textPrimary, marginBottom: spacing.sm },
  clearC: { color: colors.primary, fontWeight: "600", paddingVertical: 10 },
  custOpt: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  closeBtn: { padding: 12, alignItems: "center", marginTop: 8 },
  closeBtnText: { color: colors.primary, fontWeight: "700" },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: spacing.md, backgroundColor: "#fff" },
  histCard: { backgroundColor: "#fff", padding: spacing.md, borderRadius: radii.md, marginBottom: 8, flexDirection: "row", alignItems: "center", ...shadow },
});
