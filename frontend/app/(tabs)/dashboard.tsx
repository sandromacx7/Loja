import { useCallback, useState } from "react";
import { View, Text, StyleSheet, ScrollView, RefreshControl, Dimensions, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LineChart } from "react-native-chart-kit";
import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { colors, radii, shadow, spacing } from "@/src/theme";

type Dash = {
  sales_today: { total: number; profit: number; count: number };
  sales_week: { total: number; profit: number; count: number };
  sales_month: { total: number; profit: number; count: number };
  total_products: number;
  low_stock_count: number;
  total_customers: number;
  chart: { labels: string[]; values: number[] };
};

const fmt = (v: number) => `R$ ${v.toFixed(2).replace(".", ",")}`;

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<Dash | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const d = await api<Dash>("/dashboard");
      setData(d);
    } catch (e) {
      console.log("dashboard err", e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const width = Dimensions.get("window").width - 32;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <View>
          <Text style={styles.hello}>Olá, {user?.name?.split(" ")[0] || "Lojista"} 👋</Text>
          <Text style={styles.subtitle}>Bem-vinda à sua loja</Text>
        </View>
        <View style={styles.headerIcon}>
          <Ionicons name="storefront" size={24} color={colors.primary} />
        </View>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: spacing.md, paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        >
          <View style={styles.row}>
            <KpiCard testID="kpi-today" label="Hoje" value={fmt(data?.sales_today.total || 0)} icon="cash" color={colors.primary} sub={`${data?.sales_today.count || 0} vendas`} />
            <KpiCard testID="kpi-week" label="Semana" value={fmt(data?.sales_week.total || 0)} icon="calendar" color={colors.secondary} sub={`${data?.sales_week.count || 0} vendas`} />
          </View>
          <View style={styles.row}>
            <KpiCard testID="kpi-month" label="Mês" value={fmt(data?.sales_month.total || 0)} icon="trending-up" color={colors.accentGreen} sub={`${data?.sales_month.count || 0} vendas`} dark />
            <KpiCard testID="kpi-profit" label="Lucro Mês" value={fmt(data?.sales_month.profit || 0)} icon="wallet" color={colors.accentYellow} sub="líquido" dark />
          </View>
          <View style={styles.row}>
            <KpiCard testID="kpi-products" label="Produtos" value={`${data?.total_products || 0}`} icon="cube" color={colors.primaryLight} sub="em catálogo" />
            <KpiCard testID="kpi-low-stock" label="Estoque baixo" value={`${data?.low_stock_count || 0}`} icon="alert-circle" color={colors.error} sub="alerta" />
          </View>

          <View style={styles.chartCard}>
            <Text style={styles.chartTitle}>Vendas — últimos 7 dias</Text>
            {data && data.chart.values.some((v) => v > 0) ? (
              <LineChart
                data={{ labels: data.chart.labels, datasets: [{ data: data.chart.values }] }}
                width={width - 16}
                height={200}
                yAxisLabel="R$"
                chartConfig={{
                  backgroundColor: "#fff",
                  backgroundGradientFrom: "#fff",
                  backgroundGradientTo: "#fff",
                  decimalPlaces: 0,
                  color: (op = 1) => `rgba(255, 154, 162, ${op})`,
                  labelColor: () => colors.textSecondary,
                  propsForDots: { r: "5", strokeWidth: "2", stroke: colors.primary },
                }}
                bezier
                style={{ borderRadius: radii.md }}
              />
            ) : (
              <View style={styles.emptyChart}>
                <Ionicons name="bar-chart-outline" size={36} color={colors.textSecondary} />
                <Text style={{ color: colors.textSecondary, marginTop: 8 }}>Nenhuma venda registrada ainda</Text>
              </View>
            )}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function KpiCard({ testID, label, value, icon, color, sub, dark }: any) {
  return (
    <View testID={testID} style={[styles.kpi, { backgroundColor: color + (dark ? "" : "20") }]}>
      <View style={[styles.kpiIcon, { backgroundColor: dark ? "rgba(255,255,255,0.4)" : color }]}>
        <Ionicons name={icon} size={18} color={dark ? colors.textPrimary : "#fff"} />
      </View>
      <Text style={styles.kpiLabel}>{label}</Text>
      <Text style={styles.kpiValue}>{value}</Text>
      <Text style={styles.kpiSub}>{sub}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: spacing.md },
  hello: { fontSize: 22, fontWeight: "800", color: colors.textPrimary },
  subtitle: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  headerIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", ...shadow },
  row: { flexDirection: "row", gap: spacing.sm, marginBottom: spacing.sm },
  kpi: { flex: 1, borderRadius: radii.lg, padding: spacing.md, ...shadow },
  kpiIcon: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", marginBottom: 8 },
  kpiLabel: { fontSize: 12, color: colors.textSecondary, fontWeight: "600" },
  kpiValue: { fontSize: 18, fontWeight: "800", color: colors.textPrimary, marginTop: 2 },
  kpiSub: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  chartCard: { backgroundColor: "#fff", borderRadius: radii.lg, padding: spacing.md, marginTop: spacing.sm, ...shadow },
  chartTitle: { fontSize: 15, fontWeight: "700", color: colors.textPrimary, marginBottom: spacing.sm },
  emptyChart: { paddingVertical: spacing.xl, alignItems: "center" },
});
