import { useCallback, useState } from "react";
import { View, Text, StyleSheet, FlatList } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api";
import { colors, radii, shadow, spacing } from "@/src/theme";

type Mv = { id: string; product_name: string; type: string; quantity: number; reason: string; created_at: string };

export default function Stock() {
  const [items, setItems] = useState<Mv[]>([]);
  const load = useCallback(async () => { try { setItems(await api<Mv[]>("/stock/movements")); } catch (e) {} }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <Stack.Screen options={{ headerShown: true, title: "Estoque & Movimentações", headerStyle: { backgroundColor: colors.background }, headerTitleStyle: { color: colors.textPrimary } }} />
      <FlatList
        data={items}
        keyExtractor={i => i.id}
        contentContainerStyle={{ padding: spacing.md }}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={[styles.icon, { backgroundColor: item.type === "in" ? colors.accentGreen : colors.error + "40" }]}>
              <Ionicons name={item.type === "in" ? "arrow-down" : "arrow-up"} size={18} color={item.type === "in" ? "#256650" : colors.error} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{item.product_name}</Text>
              <Text style={styles.meta}>{item.reason}</Text>
              <Text style={styles.date}>{new Date(item.created_at).toLocaleString("pt-BR")}</Text>
            </View>
            <Text style={[styles.qty, { color: item.type === "in" ? "#256650" : colors.error }]}>{item.type === "in" ? "+" : "-"}{item.quantity}</Text>
          </View>
        )}
        ListEmptyComponent={<Text style={{ textAlign: "center", color: colors.textSecondary, marginTop: 40 }}>Nenhuma movimentação ainda</Text>}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  card: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", padding: 12, borderRadius: radii.md, marginBottom: 8, gap: 10, ...shadow },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  name: { fontWeight: "700", color: colors.textPrimary, fontSize: 14 },
  meta: { color: colors.textSecondary, fontSize: 12 },
  date: { color: colors.textSecondary, fontSize: 11, marginTop: 2 },
  qty: { fontWeight: "800", fontSize: 16 },
});
