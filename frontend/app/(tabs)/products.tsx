import { useCallback, useMemo, useState } from "react";
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, Modal, ScrollView, Image,
  Platform, KeyboardAvoidingView, Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { api, CATEGORIES, CATEGORY_COLORS } from "@/src/api";
import { colors, radii, shadow, spacing } from "@/src/theme";

type Product = {
  id: string; name: string; category: string; code: string;
  size?: string; color?: string; stock: number; min_stock: number;
  photo?: string; cost_price: number; margin: number; sale_price: number;
};

const fmt = (v: number) => `R$ ${v.toFixed(2).replace(".", ",")}`;

export default function ProductsScreen() {
  const [products, setProducts] = useState<Product[]>([]);
  const [filter, setFilter] = useState<string>("Todos");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Product | null>(null);
  const [showForm, setShowForm] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api<Product[]>("/products");
      setProducts(data);
    } catch (e) { console.log(e); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const filtered = useMemo(() => {
    return products.filter(p => {
      if (filter !== "Todos" && p.category !== filter) return false;
      if (query && !p.name.toLowerCase().includes(query.toLowerCase()) && !p.code.toLowerCase().includes(query.toLowerCase())) return false;
      return true;
    });
  }, [products, filter, query]);

  const remove = async (id: string) => {
    await api(`/products/${id}`, { method: "DELETE" });
    load();
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <Text style={styles.title}>Produtos</Text>
        <Text style={styles.subtitle}>{products.length} itens no catálogo</Text>
      </View>

      <View style={styles.searchRow}>
        <Ionicons name="search" size={18} color={colors.textSecondary} />
        <TextInput
          testID="search-products"
          style={styles.search}
          placeholder="Buscar nome ou código"
          placeholderTextColor={colors.textSecondary}
          value={query}
          onChangeText={setQuery}
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRowContent} style={styles.chipRow}>
        {["Todos", ...CATEGORIES].map(c => (
          <TouchableOpacity
            key={c}
            testID={`chip-${c}`}
            onPress={() => setFilter(c)}
            style={[styles.chip, filter === c && { backgroundColor: colors.primary, borderColor: colors.primary }]}
          >
            <Text style={[styles.chipText, filter === c && { color: "#fff" }]}>{c}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <FlatList
        data={filtered}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ padding: spacing.md, paddingBottom: 100 }}
        renderItem={({ item }) => (
          <View testID={`product-${item.code}`} style={styles.card}>
            <View style={styles.thumbWrap}>
              {item.photo ? (
                <Image source={{ uri: item.photo }} style={styles.thumb} />
              ) : (
                <View style={[styles.thumb, { backgroundColor: CATEGORY_COLORS[item.category] || colors.background, alignItems: "center", justifyContent: "center" }]}>
                  <Ionicons name="image-outline" size={28} color="#fff" />
                </View>
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.pname}>{item.name}</Text>
              <Text style={styles.pmeta}>{item.code} • {item.category} {item.size ? `• Tam ${item.size}` : ""}</Text>
              <View style={styles.pricesRow}>
                <Text style={styles.price}>{fmt(item.sale_price)}</Text>
                <View style={[styles.stockBadge, { backgroundColor: item.stock <= item.min_stock ? colors.error + "30" : colors.accentGreen + "60" }]}>
                  <Text style={[styles.stockText, { color: item.stock <= item.min_stock ? colors.error : "#256650" }]}>
                    {item.stock} un
                  </Text>
                </View>
              </View>
            </View>
            <View style={{ gap: 6 }}>
              <TouchableOpacity testID={`edit-${item.code}`} onPress={() => { setEditing(item); setShowForm(true); }} style={styles.iconBtn}>
                <Ionicons name="create-outline" size={18} color={colors.primary} />
              </TouchableOpacity>
              <TouchableOpacity testID={`delete-${item.code}`} onPress={() => remove(item.id)} style={styles.iconBtn}>
                <Ionicons name="trash-outline" size={18} color={colors.error} />
              </TouchableOpacity>
            </View>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>Nenhum produto encontrado</Text>}
      />

      <TouchableOpacity testID="add-product-fab" style={styles.fab} onPress={() => { setEditing(null); setShowForm(true); }}>
        <Ionicons name="add" size={28} color="#fff" />
      </TouchableOpacity>

      <ProductForm
        visible={showForm}
        editing={editing}
        onClose={() => setShowForm(false)}
        onSaved={() => { setShowForm(false); load(); }}
      />
    </SafeAreaView>
  );
}

function ProductForm({ visible, editing, onClose, onSaved }: { visible: boolean; editing: Product | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(editing?.name || "");
  const [category, setCategory] = useState(editing?.category || CATEGORIES[0]);
  const [code, setCode] = useState(editing?.code || "");
  const [size, setSize] = useState(editing?.size || "");
  const [color, setColor] = useState(editing?.color || "");
  const [stock, setStock] = useState(String(editing?.stock ?? 0));
  const [minStock, setMinStock] = useState(String(editing?.min_stock ?? 5));
  const [cost, setCost] = useState(String(editing?.cost_price ?? ""));
  const [margin, setMargin] = useState(String(editing?.margin ?? "100"));
  const [photo, setPhoto] = useState<string | undefined>(editing?.photo);
  const [saving, setSaving] = useState(false);

  // Reset when reopening
  useFocusEffect(useCallback(() => {
    setName(editing?.name || ""); setCategory(editing?.category || CATEGORIES[0]);
    setCode(editing?.code || ""); setSize(editing?.size || ""); setColor(editing?.color || "");
    setStock(String(editing?.stock ?? 0)); setMinStock(String(editing?.min_stock ?? 5));
    setCost(String(editing?.cost_price ?? "")); setMargin(String(editing?.margin ?? "100"));
    setPhoto(editing?.photo);
  }, [editing]));

  const salePrice = useMemo(() => {
    const c = parseFloat(cost.replace(",", ".")) || 0;
    const m = parseFloat(margin.replace(",", ".")) || 0;
    return c + (c * m / 100);
  }, [cost, margin]);

  const pickImage = async (fromCamera: boolean) => {
    const perm = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert("Permissão negada", "Conceda acesso para continuar."); return; }
    const res = fromCamera
      ? await ImagePicker.launchCameraAsync({ base64: true, quality: 0.5, allowsEditing: true, aspect: [1, 1] })
      : await ImagePicker.launchImageLibraryAsync({ base64: true, quality: 0.5, allowsEditing: true, aspect: [1, 1] });
    if (!res.canceled && res.assets[0]?.base64) {
      setPhoto(`data:image/jpeg;base64,${res.assets[0].base64}`);
    }
  };

  const save = async () => {
    if (!name || !code || !cost) { Alert.alert("Atenção", "Preencha nome, código e preço de custo"); return; }
    setSaving(true);
    try {
      const payload = {
        name, category, code, size: size || null, color: color || null,
        stock: parseInt(stock) || 0, min_stock: parseInt(minStock) || 0,
        photo, cost_price: parseFloat(cost.replace(",", ".")), margin: parseFloat(margin.replace(",", ".")) || 0,
      };
      if (editing) await api(`/products/${editing.id}`, { method: "PUT", body: payload });
      else await api("/products", { method: "POST", body: payload });
      onSaved();
    } catch (e: any) {
      Alert.alert("Erro", e?.message || "Falha ao salvar");
    } finally { setSaving(false); }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={["top", "bottom"]}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={onClose} testID="close-form"><Ionicons name="close" size={26} color={colors.textPrimary} /></TouchableOpacity>
            <Text style={styles.modalTitle}>{editing ? "Editar Produto" : "Novo Produto"}</Text>
            <View style={{ width: 26 }} />
          </View>
          <ScrollView contentContainerStyle={{ padding: spacing.md, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
            <View style={styles.photoBox}>
              {photo ? <Image source={{ uri: photo }} style={styles.photoPreview} /> : <Ionicons name="image" size={48} color={colors.textSecondary} />}
              <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
                <TouchableOpacity testID="pick-camera" style={styles.smallBtn} onPress={() => pickImage(true)}>
                  <Ionicons name="camera" size={16} color="#fff" /><Text style={styles.smallBtnText}>Câmera</Text>
                </TouchableOpacity>
                <TouchableOpacity testID="pick-gallery" style={styles.smallBtn} onPress={() => pickImage(false)}>
                  <Ionicons name="images" size={16} color="#fff" /><Text style={styles.smallBtnText}>Galeria</Text>
                </TouchableOpacity>
              </View>
            </View>

            <Label text="Nome" /><TextInput testID="f-name" style={styles.input} value={name} onChangeText={setName} placeholder="Nome do produto" placeholderTextColor={colors.textSecondary} />
            <Label text="Categoria" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
              {CATEGORIES.map(c => (
                <TouchableOpacity key={c} testID={`cat-${c}`} onPress={() => setCategory(c)} style={[styles.chip, category === c && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
                  <Text style={[styles.chipText, category === c && { color: "#fff" }]}>{c}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <Label text="Código" /><TextInput testID="f-code" style={styles.input} value={code} onChangeText={setCode} placeholder="Ex: BB001" placeholderTextColor={colors.textSecondary} />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}><Label text="Tamanho" /><TextInput style={styles.input} value={size} onChangeText={setSize} placeholderTextColor={colors.textSecondary} /></View>
              <View style={{ flex: 1 }}><Label text="Cor" /><TextInput style={styles.input} value={color} onChangeText={setColor} placeholderTextColor={colors.textSecondary} /></View>
            </View>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}><Label text="Estoque" /><TextInput testID="f-stock" style={styles.input} value={stock} onChangeText={setStock} keyboardType="number-pad" placeholderTextColor={colors.textSecondary} /></View>
              <View style={{ flex: 1 }}><Label text="Estoque mínimo" /><TextInput style={styles.input} value={minStock} onChangeText={setMinStock} keyboardType="number-pad" placeholderTextColor={colors.textSecondary} /></View>
            </View>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}><Label text="Preço de custo (R$)" /><TextInput testID="f-cost" style={styles.input} value={cost} onChangeText={setCost} keyboardType="decimal-pad" placeholderTextColor={colors.textSecondary} /></View>
              <View style={{ flex: 1 }}><Label text="Margem (%)" /><TextInput testID="f-margin" style={styles.input} value={margin} onChangeText={setMargin} keyboardType="decimal-pad" placeholderTextColor={colors.textSecondary} /></View>
            </View>

            <View style={styles.saleBox}>
              <Text style={{ color: colors.textSecondary, fontSize: 13 }}>Preço de venda (auto):</Text>
              <Text testID="f-sale-price" style={{ fontSize: 24, fontWeight: "800", color: colors.primary }}>{fmt(salePrice)}</Text>
            </View>

            <TouchableOpacity testID="save-product" style={[styles.saveBtn, saving && { opacity: 0.6 }]} onPress={save} disabled={saving}>
              <Text style={styles.saveBtnText}>{saving ? "Salvando..." : "Salvar produto"}</Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

function Label({ text }: { text: string }) { return <Text style={styles.label}>{text}</Text>; }

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { padding: spacing.md, paddingBottom: 4 },
  title: { fontSize: 24, fontWeight: "800", color: colors.textPrimary },
  subtitle: { color: colors.textSecondary, fontSize: 13 },
  searchRow: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", margin: spacing.md, marginTop: spacing.sm, padding: 10, borderRadius: radii.full, ...shadow, gap: 8 },
  search: { flex: 1, fontSize: 15, color: colors.textPrimary },
  chipRow: { maxHeight: 56 },
  chipRowContent: { paddingHorizontal: spacing.md, gap: 8, alignItems: "center", height: 56 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: "#fff", borderWidth: 1, borderColor: colors.border, flexShrink: 0, height: 36, alignItems: "center", justifyContent: "center" },
  chipText: { fontSize: 13, color: colors.textPrimary, fontWeight: "600" },
  card: { backgroundColor: "#fff", padding: 12, borderRadius: radii.lg, marginBottom: 10, flexDirection: "row", alignItems: "center", gap: 12, ...shadow },
  thumbWrap: { width: 64, height: 64 },
  thumb: { width: 64, height: 64, borderRadius: radii.md },
  pname: { fontWeight: "700", color: colors.textPrimary, fontSize: 14 },
  pmeta: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  pricesRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 },
  price: { fontWeight: "800", color: colors.primary, fontSize: 16 },
  stockBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  stockText: { fontSize: 11, fontWeight: "700" },
  iconBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.background, alignItems: "center", justifyContent: "center" },
  empty: { textAlign: "center", color: colors.textSecondary, marginTop: 40 },
  fab: { position: "absolute", right: spacing.md, bottom: spacing.md + 8, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", ...shadow },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: spacing.md, backgroundColor: "#fff" },
  modalTitle: { fontSize: 18, fontWeight: "700", color: colors.textPrimary },
  label: { fontSize: 12, fontWeight: "600", color: colors.textSecondary, marginTop: 10, marginBottom: 4 },
  input: { backgroundColor: "#fff", borderRadius: radii.md, padding: 12, fontSize: 15, color: colors.textPrimary, borderWidth: 1, borderColor: colors.border },
  photoBox: { backgroundColor: "#fff", borderRadius: radii.lg, padding: spacing.md, alignItems: "center", ...shadow },
  photoPreview: { width: 120, height: 120, borderRadius: radii.md },
  smallBtn: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.primary, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radii.full },
  smallBtnText: { color: "#fff", fontWeight: "600", fontSize: 13 },
  saleBox: { backgroundColor: colors.primaryLight + "30", padding: spacing.md, borderRadius: radii.md, marginTop: spacing.md, alignItems: "center" },
  saveBtn: { backgroundColor: colors.primary, paddingVertical: 14, borderRadius: radii.full, alignItems: "center", marginTop: spacing.md },
  saveBtnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
