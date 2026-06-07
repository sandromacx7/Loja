import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/src/auth";
import { colors, radii, shadow, spacing } from "@/src/theme";

export default function More() {
  const { user, logout } = useAuth();
  const router = useRouter();

  const items = [
    { key: "stock", icon: "cube", label: "Estoque & Movimentações", color: colors.secondary, path: "/stock" },
    { key: "reports", icon: "bar-chart", label: "Relatórios", color: colors.accentGreen, path: "/reports" },
    { key: "financial", icon: "wallet", label: "Financeiro", color: colors.accentYellow, path: "/financial" },
    { key: "lowstock", icon: "alert-circle", label: "Alertas de Estoque Baixo", color: colors.error, path: "/low-stock" },
  ];

  const doLogout = async () => { await logout(); router.replace("/login"); };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <Text style={styles.title}>Mais</Text>
        <Text style={styles.subtitle}>Ferramentas e configurações</Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.md, paddingBottom: 40 }}>
        <View style={styles.profileCard}>
          <View style={styles.avatar}><Ionicons name="person" size={26} color="#fff" /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.pname}>{user?.name}</Text>
            <Text style={styles.pmeta}>{user?.email}</Text>
            <View style={styles.roleBadge}><Text style={styles.roleText}>{user?.role === "admin" ? "Admin" : "Usuário"}</Text></View>
          </View>
        </View>

        {items.map(i => (
          <TouchableOpacity key={i.key} testID={`menu-${i.key}`} style={styles.row} onPress={() => router.push(i.path as any)}>
            <View style={[styles.rowIcon, { backgroundColor: i.color }]}>
              <Ionicons name={i.icon as any} size={20} color="#fff" />
            </View>
            <Text style={styles.rowLabel}>{i.label}</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        ))}

        <TouchableOpacity testID="logout-btn" style={[styles.row, { marginTop: spacing.lg }]} onPress={doLogout}>
          <View style={[styles.rowIcon, { backgroundColor: colors.error }]}>
            <Ionicons name="log-out" size={20} color="#fff" />
          </View>
          <Text style={[styles.rowLabel, { color: colors.error }]}>Sair</Text>
        </TouchableOpacity>

        <Text style={styles.footer}>Loja Infantil • v1.0</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { padding: spacing.md },
  title: { fontSize: 24, fontWeight: "800", color: colors.textPrimary },
  subtitle: { color: colors.textSecondary, fontSize: 13 },
  profileCard: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", padding: spacing.md, borderRadius: radii.lg, marginBottom: spacing.lg, gap: 12, ...shadow },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  pname: { fontWeight: "800", color: colors.textPrimary, fontSize: 16 },
  pmeta: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  roleBadge: { backgroundColor: colors.accentGreen, alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, marginTop: 6 },
  roleText: { fontSize: 11, fontWeight: "700", color: "#256650" },
  row: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", padding: spacing.md, borderRadius: radii.md, marginBottom: 8, gap: 12, ...shadow },
  rowIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  rowLabel: { flex: 1, color: colors.textPrimary, fontWeight: "600", fontSize: 14 },
  footer: { textAlign: "center", color: colors.textSecondary, marginTop: spacing.xl, fontSize: 12 },
});
