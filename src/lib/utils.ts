import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getFirebaseErrorMessage(error: any): string {
  if (!error || !error.code) return error?.message || "An unexpected error occurred.";

  switch (error.code) {
    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "Invalid email or password. Please try again.";
    case "auth/email-already-in-use":
      return "An account with this email already exists.";
    case "auth/weak-password":
      return "Password is too weak. Please use a stronger password.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/too-many-requests":
      return "Too many failed login attempts. Please try again later.";
    case "auth/network-request-failed":
      return "Network error. Please check your internet connection.";
    default:
      return "Authentication failed. Please try again.";
  }
}

export const WHATSAPP_PLAN_REQUEST_URL = "https://wa.me/8593826375?text=Hello%20Examie%20Team%2C%0A%0AWe%20are%20interested%20in%20the%20*Premium%20Plan*%20for%20Examie%20.%0A%0AInstitution%20Name%3A%0AApproximate%20Number%20of%20Students%3A%0A%0APlease%20contact%20us%20to%20discuss%20pricing%2C%20onboarding%2C%20and%20implementation.%0A%0AThank%20you.";
