import { useCallback, useState } from "react";
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, Modal, ScrollView, Linking, Platform, KeyboardAvoidingView, Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api";
import { colors, radii, shadow, spacing } from "@/src/theme";

type Customer = { id: string; name: string; phone?: string; whatsapp?: string; address?: string };

export default function CustomersScreen() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [name, setName] = useState(""); const [phone, setPhone] = useState("");
  const [wa, setWa] = useState(""); const [addr, setAddr] = useState("");

  const load = useCallback(async () => {
    try { setCustomers(await api<Customer[]>("/customers")); } catch (e) { console.log(e); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const openForm = (c: Customer | null) => {
    setEditing(c);
    setName(c?.name || ""); setPhone(c?.phone || ""); setWa(c?.whatsapp || ""); setAddr(c?.address || "");
    setShowForm(true);
  };

  const save = async () => {
    if (!name) { Alert.alert("Atenção", "Nome obrigatório"); return; }
    try {
      const payload = { name, phone: phone || null, whatsapp: wa || null, address: addr || null };
      if (editing) await api(`/customers/${editing.id}`, { method: "PUT", body: payload });
      else await api("/customers", { method: "POST", body: payload });
      setShowForm(false); load();
    } catch (e: any) { Alert.alert("Erro", e?.message); }
  };

  const remove = async (id: string) => {
    await api(`/customers/${id}`, { method: "DELETE" }); load();
  };

  const openWhats = (wa: string) => {
    Linking.openURL(`https://wa.me/${wa.replace(/\D/g, "")}`);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <Text style={styles.title}>Clientes</Text>
        <Text style={styles.subtitle}>{customers.length} cadastrados</Text>
      </View>

      <FlatList
        data={customers}
        keyExtractor={c => c.id}
        contentContainerStyle={{ padding: spacing.md, paddingBottom: 100 }}
        renderItem={({ item }) => (
          <View testID={`customer-${item.id}`} style={styles.card}>
            <View style={styles.avatar}><Ionicons name="person" size={22} color="#fff" /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cname}>{item.name}</Text>
              {item.phone && <Text style={styles.cmeta}>📞 {item.phone}</Text>}
              {item.address && <Text style={styles.cmeta} numberOfLines={1}>📍 {item.address}</Text>}
            </View>
            <View style={{ gap: 6 }}>
              {item.whatsapp && (
                <TouchableOpacity testID={`wa-${item.id}`} onPress={() => openWhats(item.whatsapp!)} style={[styles.iconBtn, { backgroundColor: "#25D366" }]}>
                  <Ionicons name="logo-whatsapp" size={16} color="#fff" />
                </TouchableOpacity>
              )}
              <TouchableOpacity onPress={() => openForm(item)} style={styles.iconBtn}>
                <Ionicons name="create-outline" size={16} color={colors.primary} />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => remove(item.id)} style={styles.iconBtn}>
                <Ionicons name="trash-outline" size={16} color={colors.error} />
              </TouchableOpacity>
            </View>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>Nenhum cliente cadastrado</Text>}
      />

      <TouchableOpacity testID="add-customer-fab" style={styles.fab} onPress={() => openForm(null)}>
        <Ionicons name="add" size={28} color="#fff" />
      </TouchableOpacity>

      <Modal visible={showForm} animationType="slide" onRequestClose={() => setShowForm(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={["top", "bottom"]}>
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setShowForm(false)}><Ionicons name="close" size={26} color={colors.textPrimary} /></TouchableOpacity>
              <Text style={styles.modalTitle}>{editing ? "Editar cliente" : "Novo cliente"}</Text>
              <View style={{ width: 26 }} />
            </View>
            <ScrollView contentContainerStyle={{ padding: spacing.md }}>
              <Text style={styles.label}>Nome</Text>
              <TextInput testID="c-name" style={styles.input} value={name} onChangeText={setName} placeholderTextColor={colors.textSecondary} />
              <Text style={styles.label}>Telefone</Text>
              <TextInput testID="c-phone" style={styles.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholderTextColor={colors.textSecondary} />
              <Text style={styles.label}>WhatsApp (com DDD)</Text>
              <TextInput testID="c-wa" style={styles.input} value={wa} onChangeText={setWa} keyboardType="phone-pad" placeholder="5511999998888" placeholderTextColor={colors.textSecondary} />
              <Text style={styles.label}>Endereço</Text>
              <TextInput testID="c-addr" style={styles.input} value={addr} onChangeText={setAddr} multiline placeholderTextColor={colors.textSecondary} />
              <TouchableOpacity testID="save-customer" style={styles.saveBtn} onPress={save}><Text style={styles.saveBtnText}>Salvar</Text></TouchableOpacity>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { padding: spacing.md },
  title: { fontSize: 24, fontWeight: "800", color: colors.textPrimary },
  subtitle: { color: colors.textSecondary, fontSize: 13 },
  card: { flexDirection: "row", backgroundColor: "#fff", padding: 12, borderRadius: radii.lg, marginBottom: 8, alignItems: "center", gap: 10, ...shadow },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  cname: { fontWeight: "700", color: colors.textPrimary, fontSize: 15 },
  cmeta: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  iconBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.background, alignItems: "center", justifyContent: "center" },
  empty: { textAlign: "center", color: colors.textSecondary, marginTop: 40 },
  fab: { position: "absolute", right: spacing.md, bottom: spacing.md + 8, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", ...shadow },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: spacing.md, backgroundColor: "#fff" },
  modalTitle: { fontSize: 18, fontWeight: "700", color: colors.textPrimary },
  label: { fontSize: 12, fontWeight: "600", color: colors.textSecondary, marginTop: 10, marginBottom: 4 },
  input: { backgroundColor: "#fff", borderRadius: radii.md, padding: 12, fontSize: 15, color: colors.textPrimary, borderWidth: 1, borderColor: colors.border },
  saveBtn: { backgroundColor: colors.primary, paddingVertical: 14, borderRadius: radii.full, alignItems: "center", marginTop: spacing.lg },
  saveBtnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
