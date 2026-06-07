import { useCallback, useState } from "react";
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Modal, TextInput, ScrollView, Alert, KeyboardAvoidingView, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api";
import { colors, radii, shadow, spacing } from "@/src/theme";

type Entry = { id: string; type: string; description: string; amount: number; due_date?: string; paid: boolean; category?: string };

const fmt = (v: number) => `R$ ${v.toFixed(2).replace(".", ",")}`;
const TYPES = [
  { key: "receivable", label: "A Receber", color: colors.accentGreen, icon: "arrow-down-circle" },
  { key: "payable", label: "A Pagar", color: colors.error, icon: "arrow-up-circle" },
  { key: "income", label: "Receita", color: colors.secondary, icon: "trending-up" },
  { key: "expense", label: "Despesa", color: colors.accentYellow, icon: "trending-down" },
];

export default function Financial() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [show, setShow] = useState(false);
  const [type, setType] = useState("receivable");
  const [desc, setDesc] = useState(""); const [amount, setAmount] = useState(""); const [cat, setCat] = useState("");

  const load = useCallback(async () => { try { setEntries(await api<Entry[]>("/financial")); } catch (e) {} }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const save = async () => {
    if (!desc || !amount) { Alert.alert("Atenção", "Preencha descrição e valor"); return; }
    try {
      await api("/financial", { method: "POST", body: { type, description: desc, amount: parseFloat(amount.replace(",", ".")), category: cat || null } });
      setShow(false); setDesc(""); setAmount(""); setCat(""); load();
    } catch (e: any) { Alert.alert("Erro", e?.message); }
  };

  const toggle = async (id: string) => { await api(`/financial/${id}/toggle`, { method: "PUT" }); load(); };
  const remove = async (id: string) => { await api(`/financial/${id}`, { method: "DELETE" }); load(); };

  const summary = entries.reduce((acc, e) => {
    if (e.type === "receivable" || e.type === "income") acc.in += e.amount;
    else acc.out += e.amount;
    if (!e.paid && e.type === "payable") acc.duePay += e.amount;
    if (!e.paid && e.type === "receivable") acc.dueRecv += e.amount;
    return acc;
  }, { in: 0, out: 0, duePay: 0, dueRecv: 0 });

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <Stack.Screen options={{ headerShown: true, title: "Financeiro", headerStyle: { backgroundColor: colors.background }, headerTitleStyle: { color: colors.textPrimary } }} />
      <View style={{ flexDirection: "row", padding: spacing.md, gap: 8 }}>
        <View style={[styles.kpi, { backgroundColor: colors.accentGreen + "40" }]}><Text style={styles.kpiLabel}>Saldo</Text><Text style={styles.kpiVal}>{fmt(summary.in - summary.out)}</Text></View>
        <View style={[styles.kpi, { backgroundColor: colors.error + "20" }]}><Text style={styles.kpiLabel}>A pagar</Text><Text style={styles.kpiVal}>{fmt(summary.duePay)}</Text></View>
        <View style={[styles.kpi, { backgroundColor: colors.secondary + "40" }]}><Text style={styles.kpiLabel}>A receber</Text><Text style={styles.kpiVal}>{fmt(summary.dueRecv)}</Text></View>
      </View>

      <FlatList
        data={entries} keyExtractor={e => e.id}
        contentContainerStyle={{ padding: spacing.md, paddingBottom: 100 }}
        renderItem={({ item }) => {
          const t = TYPES.find(x => x.key === item.type)!;
          return (
            <View style={styles.card}>
              <View style={[styles.icon, { backgroundColor: t.color }]}><Ionicons name={t.icon as any} size={18} color="#fff" /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{item.description}</Text>
                <Text style={styles.meta}>{t.label}{item.category ? ` • ${item.category}` : ""}{item.paid ? " • ✓ Pago" : ""}</Text>
              </View>
              <Text style={styles.val}>{fmt(item.amount)}</Text>
              <TouchableOpacity onPress={() => toggle(item.id)}><Ionicons name={item.paid ? "checkmark-circle" : "ellipse-outline"} size={22} color={item.paid ? colors.success : colors.textSecondary} /></TouchableOpacity>
              <TouchableOpacity onPress={() => remove(item.id)}><Ionicons name="trash-outline" size={18} color={colors.error} /></TouchableOpacity>
            </View>
          );
        }}
        ListEmptyComponent={<Text style={styles.empty}>Nenhum lançamento ainda</Text>}
      />

      <TouchableOpacity testID="add-financial" style={styles.fab} onPress={() => setShow(true)}><Ionicons name="add" size={28} color="#fff" /></TouchableOpacity>

      <Modal visible={show} animationType="slide" onRequestClose={() => setShow(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={["top", "bottom"]}>
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setShow(false)}><Ionicons name="close" size={26} color={colors.textPrimary} /></TouchableOpacity>
              <Text style={styles.modalTitle}>Novo Lançamento</Text>
              <View style={{ width: 26 }} />
            </View>
            <ScrollView contentContainerStyle={{ padding: spacing.md }}>
              <Text style={styles.label}>Tipo</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
                {TYPES.map(t => (
                  <TouchableOpacity key={t.key} onPress={() => setType(t.key)} style={[styles.chip, type === t.key && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
                    <Text style={[styles.chipText, type === t.key && { color: "#fff" }]}>{t.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <Text style={styles.label}>Descrição</Text>
              <TextInput style={styles.input} value={desc} onChangeText={setDesc} placeholderTextColor={colors.textSecondary} />
              <Text style={styles.label}>Valor</Text>
              <TextInput style={styles.input} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholderTextColor={colors.textSecondary} />
              <Text style={styles.label}>Categoria (opcional)</Text>
              <TextInput style={styles.input} value={cat} onChangeText={setCat} placeholderTextColor={colors.textSecondary} />
              <TouchableOpacity style={styles.saveBtn} onPress={save}><Text style={styles.saveBtnText}>Salvar</Text></TouchableOpacity>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  kpi: { flex: 1, borderRadius: radii.md, padding: 12, alignItems: "center" },
  kpiLabel: { fontSize: 11, color: colors.textSecondary, fontWeight: "600" },
  kpiVal: { fontSize: 16, fontWeight: "800", color: colors.textPrimary, marginTop: 4 },
  card: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", padding: 12, borderRadius: radii.md, marginBottom: 8, gap: 10, ...shadow },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  name: { fontWeight: "700", color: colors.textPrimary, fontSize: 14 },
  meta: { color: colors.textSecondary, fontSize: 12 },
  val: { fontWeight: "800", color: colors.primary, minWidth: 80, textAlign: "right" },
  empty: { textAlign: "center", color: colors.textSecondary, padding: 40 },
  fab: { position: "absolute", right: spacing.md, bottom: spacing.md + 8, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", ...shadow },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: spacing.md, backgroundColor: "#fff" },
  modalTitle: { fontSize: 18, fontWeight: "700", color: colors.textPrimary },
  label: { fontSize: 12, fontWeight: "600", color: colors.textSecondary, marginTop: 10, marginBottom: 4 },
  input: { backgroundColor: "#fff", borderRadius: radii.md, padding: 12, fontSize: 15, color: colors.textPrimary, borderWidth: 1, borderColor: colors.border },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: "#fff", borderWidth: 1, borderColor: colors.border, flexShrink: 0, height: 36, justifyContent: "center" },
  chipText: { fontSize: 13, color: colors.textPrimary, fontWeight: "600" },
  saveBtn: { backgroundColor: colors.primary, paddingVertical: 14, borderRadius: radii.full, alignItems: "center", marginTop: spacing.lg },
  saveBtnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
