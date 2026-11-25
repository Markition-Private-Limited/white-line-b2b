import React from "react";
import AuthLanguageSwitcher from "@/components/auth/AuthLanguageSwitcher";

export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="flex-1 w-full bg-auth-bg text-foreground flex flex-col h-full overflow-y-auto">
      <AuthLanguageSwitcher />
      {children}
    </div>
  );
}
