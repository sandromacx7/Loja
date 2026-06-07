import { useCallback, useState } from "react";
import { View, Text, StyleSheet, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useFocusEffect } from "expo-router";
import { api, CATEGORY_COLORS } from "@/src/api";
import { colors, radii, shadow, spacing } from "@/src/theme";

const fmt = (v: number) => `R$ ${v.toFixed(2).replace(".", ",")}`;

export default function Reports() {
  const [top, setTop] = useState<any[]>([]);
  const [byCat, setByCat] = useState<any[]>([]);

  const load = useCallback(async () => {
    try {
      const [t, c] = await Promise.all([api("/reports/top-products"), api("/reports/sales-by-category")]);
      setTop(t as any[]); setByCat(c as any[]);
    } catch (e) {}
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const totalCat = byCat.reduce((s, c) => s + c.revenue, 0);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <Stack.Screen options={{ headerShown: true, title: "Relatórios", headerStyle: { backgroundColor: colors.background }, headerTitleStyle: { color: colors.textPrimary } }} />
      <ScrollView contentContainerStyle={{ padding: spacing.md, paddingBottom: 40 }}>
        <Text style={styles.h2}>Produtos mais vendidos</Text>
        {top.length === 0 && <Text style={styles.empty}>Sem vendas registradas</Text>}
        {top.map((p, i) => (
          <View key={p.product_id} style={styles.card}>
            <Text style={styles.rank}>#{i + 1}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{p.name}</Text>
              <Text style={styles.meta}>{p.quantity} un vendidas</Text>
            </View>
            <Text style={styles.val}>{fmt(p.revenue)}</Text>
          </View>
        ))}

        <Text style={[styles.h2, { marginTop: spacing.lg }]}>Vendas por categoria</Text>
        {byCat.length === 0 && <Text style={styles.empty}>Sem dados</Text>}
        {byCat.map(c => (
          <View key={c.category} style={styles.catCard}>
            <View style={styles.catRow}>
              <View style={[styles.dot, { backgroundColor: CATEGORY_COLORS[c.category] || colors.primary }]} />
              <Text style={styles.catName}>{c.category}</Text>
              <Text style={styles.val}>{fmt(c.revenue)}</Text>
            </View>
            <View style={styles.barBg}>
              <View style={[styles.barFill, { width: `${(c.revenue / (totalCat || 1)) * 100}%`, backgroundColor: CATEGORY_COLORS[c.category] || colors.primary }]} />
            </View>
            <Text style={styles.meta}>{c.quantity} itens</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  h2: { fontSize: 16, fontWeight: "800", color: colors.textPrimary, marginBottom: spacing.sm },
  card: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", padding: 12, borderRadius: radii.md, marginBottom: 8, gap: 10, ...shadow },
  rank: { fontSize: 18, fontWeight: "800", color: colors.primary, width: 32 },
  name: { fontWeight: "700", color: colors.textPrimary, fontSize: 14 },
  meta: { color: colors.textSecondary, fontSize: 12 },
  val: { fontWeight: "800", color: colors.primary },
  catCard: { backgroundColor: "#fff", padding: spacing.md, borderRadius: radii.md, marginBottom: 8, ...shadow },
  catRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  catName: { flex: 1, fontWeight: "700", color: colors.textPrimary },
  dot: { width: 12, height: 12, borderRadius: 6 },
  barBg: { height: 8, backgroundColor: colors.background, borderRadius: 4, marginTop: 8 },
  barFill: { height: 8, borderRadius: 4 },
  empty: { textAlign: "center", color: colors.textSecondary, padding: 20 },
});
