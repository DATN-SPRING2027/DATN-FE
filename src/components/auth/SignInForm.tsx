"use client";

import Input from "@/components/form/input/InputField";
import Label from "@/components/form/Label";
import Button from "@/components/ui/button/Button";
import Alert from "@/components/ui/alert/Alert";
import GoogleOAuthButton from "@/components/auth/GoogleOAuthButton";
import Select from "@/components/form/Select";
import { Link, useRouter } from "@/i18n/navigation";
import { ApiError, hasClientSessionHint } from "@/lib/api-client";
import {
  useSignInSessionQuery,
  useSharedLoginMutation,
} from "@/lib/queries/auth/useSharedSignIn";
import { ArrowRightIcon, EnvelopeIcon, EyeCloseIcon, EyeIcon } from "@/icons";
import { useTranslations } from "next-intl";
import {
  useEffect,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import styles from "./auth-experience.module.css";
import { isSafeInvitationReturnTo } from "@/lib/queries/organization-memberships/organization-invitations";

const subscribeNoop = () => () => undefined;

export default function SignInForm({
  googleStatus,
  returnTo,
  initialEmail,
  switchAccount = false,
  hasSessionCookie = false,
}: {
  googleStatus?:
    | "organization-required"
    | "failed"
    | "cancelled"
    | "unavailable";
  returnTo?: string;
  initialEmail?: string;
  switchAccount?: boolean;
  hasSessionCookie?: boolean;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [hasSubmittedSwitch, setHasSubmittedSwitch] = useState(false);
  const [manualProbeEnabled, setManualProbeEnabled] = useState(false);
  const hasSessionHint = useSyncExternalStore(
    subscribeNoop,
    hasClientSessionHint,
    () => hasSessionCookie,
  );
  const safeReturnTo = isSafeInvitationReturnTo(returnTo)
    ? returnTo
    : undefined;
  const [email, setEmail] = useState(initialEmail ?? "");
  const [password, setPassword] = useState("");
  const [organizationId, setOrganizationId] = useState("");
  const [organizations, setOrganizations] = useState<
    readonly { id: string; name: string }[]
  >([]);
  const [sessionError, setSessionError] = useState(false);
  const t = useTranslations("auth");
  const ui = useTranslations("authExperience");
  const router = useRouter();
  const currentUser = useSignInSessionQuery({
    enabled: hasSessionCookie || hasSessionHint || manualProbeEnabled,
  });
  const login = useSharedLoginMutation();

  useEffect(() => {
    if (googleStatus) {
      return;
    }
    if (switchAccount && !hasSubmittedSwitch) {
      return;
    }
    if (currentUser.isSuccess && !currentUser.isFetching && currentUser.data) {
      const nextDestination =
        currentUser.data.context === "PLATFORM"
          ? "/platform"
          : currentUser.data.context === "ORGANIZATION" &&
              "organizationId" in currentUser.data &&
              Boolean(currentUser.data.organizationId)
            ? (safeReturnTo ?? "/dashboard")
            : (safeReturnTo ?? "/select-organization");
      router.replace(nextDestination as never);
    }
  }, [
    currentUser.isSuccess,
    currentUser.isFetching,
    currentUser.data,
    googleStatus,
    hasSubmittedSwitch,
    router,
    safeReturnTo,
    switchAccount,
  ]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSessionError(false);
    try {
      await login.mutateAsync({
        email: email.trim(),
        password,
        ...(organizationId ? { organizationId: organizationId.trim() } : {}),
      });
      setManualProbeEnabled(true);
      const session = await currentUser.refetch();
      if (session.isError || !session.data) {
        setSessionError(true);
      } else if (switchAccount) {
        setHasSubmittedSwitch(true);
      }
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.status === 409 &&
        error.code === "ORGANIZATION_SELECTION_REQUIRED"
      ) {
        setOrganizations(error.organizations ?? []);
      }
    }
  }

  const error = login.error instanceof ApiError ? login.error : undefined;
  const errorMessage = sessionError
    ? t("sessionError")
    : error?.status === 401
      ? t("invalidCredentials")
      : error?.status === 409
        ? t("organizationRequired")
        : error?.status === 422
          ? t("invalidInput")
          : error?.status === 429
            ? t("rateLimited")
            : login.error
              ? t("unexpectedError")
              : null;
  const googleMessage =
    googleStatus === "organization-required"
      ? t("googleOrganizationRequired")
      : googleStatus === "cancelled"
        ? t("googleCancelled")
        : googleStatus === "failed"
          ? t("googleFailed")
          : googleStatus === "unavailable"
            ? t("googleUnavailable")
            : null;

  return (
    <main className={styles.signin}>
      <header className={styles.formHeading}>
        <p className={styles.eyebrow}>{ui("eyebrow")}</p>
        <h1>
          {ui("signinTitle")}
          <span aria-hidden="true">.</span>
        </h1>
        <p className={styles.introduction}>
          {ui("signinHint")}{" "}
          {safeReturnTo ? null : <Link href="/signup">{ui("signinJoin")}</Link>}
        </p>
      </header>
      {googleMessage && (
        <div className="mb-4">
          <Alert
            variant="error"
            title={t("googleSignInError")}
            message={googleMessage}
          />
        </div>
      )}
      <form onSubmit={handleSubmit} className={styles.signinForm}>
        {errorMessage && (
          <Alert
            variant="error"
            title={t("signInError")}
            message={errorMessage}
          />
        )}
        <div className={styles.field}>
          <Label htmlFor="signin-email">{ui("email")}</Label>
          <Input
            id="signin-email"
            name="email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setOrganizationId("");
              setOrganizations([]);
            }}
            placeholder={ui("emailPlaceholder")}
          />
          <EnvelopeIcon aria-hidden="true" className={styles.fieldIcon} />
        </div>
        <div className={styles.field}>
          <Label htmlFor="signin-password">{ui("password")}</Label>
          <Input
            id="signin-password"
            name="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setOrganizationId("");
              setOrganizations([]);
            }}
            type={showPassword ? "text" : "password"}
            placeholder={ui("passwordPlaceholder")}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className={styles.passwordToggle}
            aria-label={ui(showPassword ? "hidePassword" : "showPassword")}
            aria-pressed={showPassword}
            aria-controls="signin-password"
          >
            {showPassword ? (
              <EyeIcon aria-hidden="true" />
            ) : (
              <EyeCloseIcon aria-hidden="true" />
            )}
          </button>
        </div>
        {organizations.length > 0 && (
          <div className={styles.organizationSelect}>
            <Label htmlFor="signin-organization">{t("organizationId")}</Label>
            <Select
              id="signin-organization"
              placeholder={t("selectOrganization")}
              options={organizations.map((organization) => ({
                value: organization.id,
                label: organization.name,
              }))}
              onChange={setOrganizationId}
            />
          </div>
        )}
        <div className={`${styles.formOptions} justify-end`}>
          <Link href="/reset-password">{t("forgotPasswordLink")}</Link>
        </div>
        <Button
          type="submit"
          className={styles.primaryButton}
          disabled={
            login.isPending ||
            currentUser.isFetching ||
            (organizations.length > 0 && !organizationId)
          }
          endIcon={
            <ArrowRightIcon
              aria-hidden="true"
              className="h-4 w-4 rtl:rotate-180"
            />
          }
        >
          {ui(login.isPending ? "signingIn" : "signIn")}
        </Button>
      </form>
      <div className={styles.separator}>
        <span>{ui("alternative")}</span>
      </div>
      <div className={styles.googleButton}>
        <GoogleOAuthButton label={t("continueWithGoogle")} />
      </div>
    </main>
  );
}
