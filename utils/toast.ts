import { toast } from "svelte-sonner";

export const showErrorToast = (message: string) => toast.error(message, { duration: 3000 });
