// react-hot-toast draws its own elements, so its messages are translated here.
import base, { type ToastOptions } from "react-hot-toast";
import { tr } from "./runtime";

type Message = Parameters<typeof base>[0];
const say = (message: Message) => (typeof message === "string" ? tr(message) : message);

const toast = Object.assign((message: Message, options?: ToastOptions) => base(say(message), options), {
  success: (message: Message, options?: ToastOptions) => base.success(say(message), options),
  error: (message: Message, options?: ToastOptions) => base.error(say(message), options),
  loading: (message: Message, options?: ToastOptions) => base.loading(say(message), options),
  custom: base.custom,
  dismiss: base.dismiss,
});

export default toast;
