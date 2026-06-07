import { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/src/auth";
import { colors, radii, shadow, spacing } from "@/src/theme";

export default function Login() {
  const router = useRouter();
  const { login, register } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    setLoading(true);
    try {
      if (mode === "login") await login(email.trim().toLowerCase(), password);
      else await register(name.trim(), email.trim().toLowerCase(), password);
      router.replace("/(tabs)/dashboard");
    } catch (e: any) {
      setError(e?.message || "Erro inesperado");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.logoWrap}>
            <View style={styles.logoCircle}>
              <Ionicons name="storefront" size={48} color={colors.primary} />
            </View>
            <Text style={styles.appName}>Loja Infantil</Text>
            <Text style={styles.appSub}>Gestão da sua loja na palma da mão</Text>
          </View>

          <View style={styles.card}>
            <View style={styles.tabRow}>
              <TouchableOpacity
                testID="tab-login"
                style={[styles.tab, mode === "login" && styles.tabActive]}
                onPress={() => setMode("login")}
              >
                <Text style={[styles.tabText, mode === "login" && styles.tabTextActive]}>Entrar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="tab-register"
                style={[styles.tab, mode === "register" && styles.tabActive]}
                onPress={() => setMode("register")}
              >
                <Text style={[styles.tabText, mode === "register" && styles.tabTextActive]}>Criar conta</Text>
              </TouchableOpacity>
            </View>

            {mode === "register" && (
              <TextInput
                testID="input-name"
                style={styles.input}
                placeholder="Seu nome"
                placeholderTextColor={colors.textSecondary}
                value={name}
                onChangeText={setName}
              />
            )}
            <TextInput
              testID="input-email"
              style={styles.input}
              placeholder="Email"
              placeholderTextColor={colors.textSecondary}
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
            <TextInput
              testID="input-password"
              style={styles.input}
              placeholder="Senha"
              placeholderTextColor={colors.textSecondary}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />

            {error && (
              <Text testID="auth-error" style={styles.error}>
                {error}
              </Text>
            )}

            <TouchableOpacity
              testID="submit-auth-button"
              style={[styles.button, loading && { opacity: 0.6 }]}
              onPress={submit}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>{mode === "login" ? "Entrar" : "Criar conta"}</Text>
              )}
            </TouchableOpacity>

            <Text style={styles.hint}>
              {mode === "login"
                ? "Não tem conta? Toque em 'Criar conta'"
                : "A primeira conta criada terá perfil de Admin"}
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { flexGrow: 1, padding: spacing.lg, justifyContent: "center" },
  logoWrap: { alignItems: "center", marginBottom: spacing.xl },
  logoCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    ...shadow,
  },
  appName: { fontSize: 28, fontWeight: "800", color: colors.textPrimary, marginTop: spacing.md },
  appSub: { fontSize: 14, color: colors.textSecondary, marginTop: 4 },
  card: { backgroundColor: colors.surface, padding: spacing.lg, borderRadius: radii.lg, ...shadow },
  tabRow: { flexDirection: "row", backgroundColor: colors.background, borderRadius: radii.full, padding: 4, marginBottom: spacing.md },
  tab: { flex: 1, paddingVertical: 10, alignItems: "center", borderRadius: radii.full },
  tabActive: { backgroundColor: colors.primary },
  tabText: { fontWeight: "600", color: colors.textSecondary },
  tabTextActive: { color: "#fff" },
  input: {
    backgroundColor: colors.background,
    borderRadius: radii.md,
    padding: 14,
    fontSize: 16,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  button: {
    backgroundColor: colors.primary,
    borderRadius: radii.full,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: spacing.sm,
  },
  buttonText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  error: { color: colors.error, textAlign: "center", marginVertical: spacing.sm },
  hint: { textAlign: "center", color: colors.textSecondary, marginTop: spacing.md, fontSize: 12 },
});
