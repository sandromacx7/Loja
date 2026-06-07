import { useCallback, useState } from "react";
import { View, Text, StyleSheet, FlatList } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api";
import { colors, radii, shadow, spacing } from "@/src/theme";

type P = { id: string; name: string; code: string; stock: number; min_stock: number; category: string };

export default function LowStock() {
  const [items, setItems] = useState<P[]>([]);
  const load = useCallback(async () => { try { setItems(await api<P[]>("/products/low-stock")); } catch (e) {} }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <Stack.Screen options={{ headerShown: true, title: "Estoque Baixo", headerStyle: { backgroundColor: colors.background }, headerTitleStyle: { color: colors.textPrimary } }} />
      <FlatList
        data={items} keyExtractor={i => i.id}
        contentContainerStyle={{ padding: spacing.md }}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.icon}><Ionicons name="alert" size={20} color="#fff" /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.meta}>{item.code} • {item.category}</Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={styles.stock}>{item.stock} un</Text>
              <Text style={styles.min}>mín {item.min_stock}</Text>
            </View>
          </View>
        )}
        ListEmptyComponent={
          <View style={{ alignItems: "center", marginTop: 60 }}>
            <Ionicons name="checkmark-circle" size={64} color={colors.success} />
            <Text style={{ color: colors.textSecondary, marginTop: 12 }}>Tudo certo! Sem alertas de estoque.</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  card: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", padding: 12, borderRadius: radii.md, marginBottom: 8, gap: 10, ...shadow },
  icon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.error, alignItems: "center", justifyContent: "center" },
  name: { fontWeight: "700", color: colors.textPrimary, fontSize: 14 },
  meta: { color: colors.textSecondary, fontSize: 12 },
  stock: { fontWeight: "800", color: colors.error, fontSize: 16 },
  min: { color: colors.textSecondary, fontSize: 11 },
});
