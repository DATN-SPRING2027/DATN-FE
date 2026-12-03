"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";
import Label from "@/components/form/Label";
import Select from "@/components/form/Select";

export type MeetingDevices = {
  microphoneId: string;
  cameraId: string;
  speakerId: string;
};
export const DEFAULT_MEETING_DEVICES: MeetingDevices = {
  microphoneId: "",
  cameraId: "",
  speakerId: "",
};

export default function MeetingDeviceFields({
  devices,
  availableDevices,
  onChange,
  disabled = false,
  supportsOutput = false,
}: {
  devices: MeetingDevices;
  availableDevices: MediaDeviceInfo[];
  onChange: (kind: keyof MeetingDevices, deviceId: string) => void;
  disabled?: boolean;
  supportsOutput?: boolean;
}) {
  const t = useTranslations("meetings");
  const id = useId();
  const fields = [
    { field: "microphoneId", kind: "audioinput", label: "microphone" },
    { field: "cameraId", kind: "videoinput", label: "camera" },
    ...(supportsOutput
      ? [{ field: "speakerId", kind: "audiooutput", label: "speaker" }]
      : []),
  ] as const;
  return (
    <div className="space-y-3">
      {fields.map(({ field, kind, label }) => (
        <div key={field}>
          <Label htmlFor={`${id}-${field}`} className="mb-1 text-sm">
            {t(label)}
          </Label>
          <Select
            id={`${id}-${field}`}
            value={devices[field as keyof MeetingDevices]}
            disabled={disabled}
            allowEmpty
            placeholder={t("systemDefault")}
            onChange={(value) => onChange(field as keyof MeetingDevices, value)}
            className="h-10 bg-white py-2 ps-3 pe-9 text-sm dark:bg-gray-900 [@media(pointer:coarse)]:h-11"
            options={availableDevices
              .filter(
                (device) =>
                  device.kind === kind &&
                  device.deviceId &&
                  device.deviceId !== "default",
              )
              .map((device, index) => ({
                value: device.deviceId,
                label: device.label || `${t(label)} ${index + 1}`,
              }))}
          />
        </div>
      ))}
    </div>
  );
}
