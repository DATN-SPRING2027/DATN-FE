"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { RobotStatus } from "./Robot3D";

const STATUS_MOTION: Record<
  RobotStatus,
  {
    speed: number;
    height: number;
    tilt: number;
    timeScale: number;
    lightIntensity: number;
  }
> = {
  idle: {
    speed: 1.6,
    height: 0.06,
    tilt: 0.04,
    timeScale: 0.85,
    lightIntensity: 1.8,
  },
  thinking: {
    speed: 4.2,
    height: 0.09,
    tilt: 0.13,
    timeScale: 1.65,
    lightIntensity: 3.2,
  },
  speaking: {
    speed: 5.0,
    height: 0.1,
    tilt: 0.1,
    timeScale: 1.35,
    lightIntensity: 2.6,
  },
  happy: {
    speed: 7.0,
    height: 0.18,
    tilt: 0.18,
    timeScale: 1.85,
    lightIntensity: 3.5,
  },
};

let cachedGltfPromise: Promise<GLTF> | null = null;

function loadRobotGltf(modelPath: string): Promise<GLTF> {
  if (!cachedGltfPromise) {
    const loader = new GLTFLoader();
    cachedGltfPromise = new Promise<GLTF>((resolve, reject) => {
      loader.load(
        modelPath,
        (gltf) => resolve(gltf),
        undefined,
        (error) => {
          cachedGltfPromise = null;
          reject(error);
        },
      );
    });
  }
  return cachedGltfPromise;
}

function isWebGLSupportedEnvironment(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }
  if (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent)) {
    return false;
  }
  return typeof window.WebGLRenderingContext !== "undefined";
}

function disposeMaterialTextures(material: THREE.Material): void {
  const record = material as unknown as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    const val = record[key];
    if (
      val &&
      typeof val === "object" &&
      "isTexture" in val &&
      typeof (val as THREE.Texture).dispose === "function"
    ) {
      (val as THREE.Texture).dispose();
    }
  }
  material.dispose();
}

function disposeSceneResources(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === "function") {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        for (const mat of mesh.material) {
          disposeMaterialTextures(mat);
        }
      } else {
        disposeMaterialTextures(mesh.material);
      }
    }
  });
}

export default function Robot3DCanvas({
  status = "idle",
  modelPath = "/models/robot.glb",
  interactiveMouse = true,
  onLoaded,
  onFailed,
}: {
  status?: RobotStatus;
  modelPath?: string;
  interactiveMouse?: boolean;
  onLoaded?: () => void;
  onFailed?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const statusRef = useRef<RobotStatus>(status);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const onLoadedRef = useRef(onLoaded);
  const onFailedRef = useRef(onFailed);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    onLoadedRef.current = onLoaded;
    onFailedRef.current = onFailed;
  }, [onLoaded, onFailed]);

  useEffect(() => {
    if (!interactiveMouse || typeof window === "undefined") return;

    const handlePointerMove = (event: MouseEvent) => {
      if (document.hidden) return;
      const nx = (event.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      const ny = -((event.clientY / Math.max(window.innerHeight, 1)) * 2 - 1);
      pointerRef.current = {
        x: Math.max(-1, Math.min(1, nx)),
        y: Math.max(-1, Math.min(1, ny)),
      };
    };

    window.addEventListener("mousemove", handlePointerMove, { passive: true });
    return () => {
      window.removeEventListener("mousemove", handlePointerMove);
    };
  }, [interactiveMouse]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !isWebGLSupportedEnvironment()) {
      onFailedRef.current?.();
      return;
    }

    let disposed = false;
    let frameId = 0;
    let isVisible = true;
    let renderer: THREE.WebGLRenderer | null = null;

    const reducedMotionQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    let prefersReducedMotion = Boolean(reducedMotionQuery?.matches);

    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "default",
      });
    } catch {
      onFailedRef.current?.();
      return;
    }

    const width = Math.max(container.clientWidth, 120);
    const height = Math.max(container.clientHeight, 120);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const canvas = renderer.domElement;
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    container.innerHTML = "";
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 100);
    camera.position.set(0, 0.08, 4.7);

    const ambientLight = new THREE.AmbientLight(0xffffff, 1.85);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
    keyLight.position.set(3, 5, 4);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.4);
    rimLight.position.set(-3, 2, -2);
    scene.add(rimLight);

    const glowLight = new THREE.PointLight(0x3b82f6, 2.0, 8);
    glowLight.position.set(0, 0.2, 2.2);
    scene.add(glowLight);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    let mixer: THREE.AnimationMixer | null = null;
    let primaryAction: THREE.AnimationAction | null = null;
    let eyesNode: THREE.Object3D | null = null;
    let mouthNode: THREE.Object3D | null = null;
    let leftHandNode: THREE.Object3D | null = null;
    let rightHandNode: THREE.Object3D | null = null;
    let waveNodes: THREE.Object3D[] = [];
    let baseMouthScaleY = 1;
    let baseEyesScaleY = 1;
    let lastRenderTime = 0;

    const clock = new THREE.Clock();

    const stopLoop = () => {
      if (frameId !== 0) {
        window.cancelAnimationFrame(frameId);
        frameId = 0;
      }
    };

    const renderStaticFrame = () => {
      if (disposed || !renderer) return;
      renderer.render(scene, camera);
    };

    const animate = (now: number) => {
      if (disposed || !renderer || document.hidden || !isVisible || prefersReducedMotion) {
        frameId = 0;
        return;
      }
      frameId = window.requestAnimationFrame(animate);

      const currentStatus = statusRef.current;
      // Throttle passive idle rendering to ~30fps; keep full 60fps during active states
      const minIntervalMs = currentStatus === "idle" ? 33 : 0;
      if (minIntervalMs > 0 && now - lastRenderTime < minIntervalMs) {
        return;
      }
      lastRenderTime = now;

      const delta = Math.min(clock.getDelta(), 0.1);
      const t = clock.getElapsedTime();
      const cfg = STATUS_MOTION[currentStatus] || STATUS_MOTION.idle;

      if (mixer) {
        if (primaryAction) {
          primaryAction.timeScale = THREE.MathUtils.lerp(
            primaryAction.timeScale,
            cfg.timeScale,
            0.08,
          );
        }
        mixer.update(delta);
      }

      glowLight.intensity = THREE.MathUtils.lerp(
        glowLight.intensity,
        cfg.lightIntensity,
        0.1,
      );

      const targetY = Math.sin(t * cfg.speed) * cfg.height;
      const targetRotZ = Math.sin(t * cfg.speed * 0.55) * cfg.tilt;
      const mouseYaw = interactiveMouse ? pointerRef.current.x * 0.28 : 0;
      const mousePitch = interactiveMouse ? -pointerRef.current.y * 0.16 : 0;

      const scanYaw =
        currentStatus === "thinking"
          ? Math.sin(t * 2.6) * 0.25
          : Math.sin(t * 0.8) * 0.12;

      rootGroup.position.y = THREE.MathUtils.lerp(
        rootGroup.position.y,
        targetY,
        0.12,
      );
      rootGroup.rotation.z = THREE.MathUtils.lerp(
        rootGroup.rotation.z,
        targetRotZ,
        0.12,
      );
      rootGroup.rotation.y = THREE.MathUtils.lerp(
        rootGroup.rotation.y,
        scanYaw + mouseYaw,
        0.08,
      );
      rootGroup.rotation.x = THREE.MathUtils.lerp(
        rootGroup.rotation.x,
        mousePitch + (currentStatus === "thinking" ? 0.08 : 0),
        0.08,
      );

      const pulseScale =
        currentStatus === "happy"
          ? 1 + Math.sin(t * 7.5) * 0.045
          : currentStatus === "speaking"
            ? 1 + Math.sin(t * 5.5) * 0.02
            : 1;
      rootGroup.scale.setScalar(
        THREE.MathUtils.lerp(rootGroup.scale.x, pulseScale, 0.15),
      );

      if (mouthNode) {
        if (currentStatus === "speaking") {
          const talkFactor = 0.65 + Math.abs(Math.sin(t * 18)) * 0.95;
          mouthNode.scale.y = baseMouthScaleY * talkFactor;
        } else if (currentStatus === "happy") {
          mouthNode.scale.y = baseMouthScaleY * 1.25;
        } else {
          mouthNode.scale.y = THREE.MathUtils.lerp(
            mouthNode.scale.y,
            baseMouthScaleY,
            0.15,
          );
        }
      }

      if (eyesNode) {
        const blinkCycle = t % 3.8;
        const isBlinking = blinkCycle > 3.65;
        const targetEyeY = isBlinking
          ? baseEyesScaleY * 0.15
          : currentStatus === "happy"
            ? baseEyesScaleY * 1.18
            : baseEyesScaleY;
        eyesNode.scale.y = THREE.MathUtils.lerp(
          eyesNode.scale.y,
          targetEyeY,
          0.25,
        );
      }

      if (leftHandNode && rightHandNode) {
        if (currentStatus === "happy") {
          leftHandNode.rotation.z = Math.sin(t * 10) * 0.25;
          rightHandNode.rotation.z = -Math.sin(t * 10) * 0.25;
        } else if (currentStatus === "speaking") {
          leftHandNode.rotation.x = Math.sin(t * 6) * 0.15;
          rightHandNode.rotation.x = -Math.sin(t * 6) * 0.15;
        }
      }

      if (waveNodes.length > 0 && currentStatus === "thinking") {
        waveNodes.forEach((wave, index) => {
          wave.rotation.y += delta * (2.2 + index * 0.5);
        });
      }

      renderer.render(scene, camera);
    };

    const startLoop = () => {
      if (disposed || frameId !== 0 || document.hidden || !isVisible) return;
      if (prefersReducedMotion) {
        renderStaticFrame();
        return;
      }
      clock.getDelta();
      frameId = window.requestAnimationFrame(animate);
    };

    loadRobotGltf(modelPath)
      .then((gltf) => {
        if (disposed) return;

        const clonedScene = gltf.scene.clone(true);
        const box = new THREE.Box3().setFromObject(clonedScene);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const longestSide = Math.max(size.x, size.y, size.z, 0.001);
        const normalizedScale = 2.25 / longestSide;

        const offsetGroup = new THREE.Group();
        clonedScene.scale.setScalar(normalizedScale);
        offsetGroup.position.set(
          -center.x * normalizedScale,
          -center.y * normalizedScale,
          -center.z * normalizedScale,
        );
        offsetGroup.add(clonedScene);
        rootGroup.add(offsetGroup);

        eyesNode = clonedScene.getObjectByName("Eyes") ?? null;
        mouthNode = clonedScene.getObjectByName("Mouth") ?? null;
        leftHandNode = clonedScene.getObjectByName("Hand origin") ?? null;
        rightHandNode = clonedScene.getObjectByName("Hand origin.002") ?? null;
        waveNodes = ["Wave", "Wave.001", "Wave.002", "Wave.003"]
          .map((name) => clonedScene.getObjectByName(name))
          .filter((node): node is THREE.Object3D => Boolean(node));

        if (mouthNode) baseMouthScaleY = mouthNode.scale.y || 1;
        if (eyesNode) baseEyesScaleY = eyesNode.scale.y || 1;

        if (gltf.animations.length > 0) {
          mixer = new THREE.AnimationMixer(clonedScene);
          const clip = gltf.animations[0];
          primaryAction = mixer.clipAction(clip);
          primaryAction.play();
        }

        renderStaticFrame();
        onLoadedRef.current?.();
        startLoop();
      })
      .catch(() => {
        if (!disposed) {
          onFailedRef.current?.();
        }
      });

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const handleReducedMotionChange = (e: MediaQueryListEvent) => {
      prefersReducedMotion = e.matches;
      if (prefersReducedMotion) {
        stopLoop();
        renderStaticFrame();
      } else {
        startLoop();
      }
    };

    const intersectionObserver =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            ([entry]) => {
              isVisible = entry.isIntersecting;
              if (!isVisible) {
                stopLoop();
              } else {
                startLoop();
              }
            },
            { threshold: 0.01 },
          )
        : null;
    intersectionObserver?.observe(container);

    document.addEventListener("visibilitychange", handleVisibilityChange);
    reducedMotionQuery?.addEventListener?.("change", handleReducedMotionChange);

    const handleResize = () => {
      if (!container || !renderer) return;
      const nextW = Math.max(container.clientWidth, 80);
      const nextH = Math.max(container.clientHeight, 80);
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH);
      if (prefersReducedMotion) {
        renderStaticFrame();
      }
    };

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(handleResize)
        : null;
    resizeObserver?.observe(container);
    window.addEventListener("resize", handleResize, { passive: true });

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      reducedMotionQuery?.removeEventListener?.(
        "change",
        handleReducedMotionChange,
      );
      stopLoop();
      intersectionObserver?.disconnect();
      resizeObserver?.disconnect();
      window.removeEventListener("resize", handleResize);
      if (mixer) {
        mixer.stopAllAction();
      }
      disposeSceneResources(scene);
      if (renderer) {
        renderer.dispose();
        renderer.forceContextLoss();
      }
      if (container.contains(canvas)) {
        container.removeChild(canvas);
      }
    };
  }, [modelPath, interactiveMouse]);

  return <div ref={containerRef} className="h-full w-full" />;
}
