"""
NAVIDOOR Lightweight Fog Classifier Trainer (MobileNetV3-Small)
Fine-tunes torchvision's MobileNetV3-Small on a bounded subset of hazy/clear images
(e.g. from RESIDE / O-HAZE / I-HAZE) and saves weights to yolo/models/mobilenet_v3_small_fog.pth.

Usage:
  py -3.10 yolo/scripts/train_fog_classifier.py --data-dir "C:/path/to/dataset" --max-per-class 400 --epochs 6

Expected folder structure inside --data-dir:
  <data-dir>/hazy/   (or foggy/)
  <data-dir>/clear/  (or gt/ or GT/)
"""

import argparse
import os
import random
from pathlib import Path
from PIL import Image

import torch
import torch.nn as nn
from torch.utils.data import Dataset, DataLoader
from torchvision import models, transforms

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}


def collect_images(folder: Path, limit: int) -> list[Path]:
    files = [p for p in folder.rglob("*") if p.suffix.lower() in IMAGE_EXTS]
    random.shuffle(files)
    return files[:limit]


class FogDataset(Dataset):
    def __init__(self, samples: list[tuple[Path, int]], transform):
        self.samples = samples
        self.transform = transform

    def __len__(self):
        return len(self.samples)

    def __getitem__(self, idx):
        path, label = self.samples[idx]
        with Image.open(path) as img:
            img = img.convert("RGB")
            return self.transform(img), label


def find_split_dirs(data_dir: Path) -> tuple[list[Path], list[Path]]:
    hazy_names = {"hazy", "foggy", "fog", "haze"}
    clear_names = {"clear", "gt", "normal"}

    hazy_dirs = [p for p in data_dir.rglob("*") if p.is_dir() and p.name.lower() in hazy_names]
    clear_dirs = [p for p in data_dir.rglob("*") if p.is_dir() and p.name.lower() in clear_names]

    if not hazy_dirs or not clear_dirs:
        raise FileNotFoundError(
            f"Could not find hazy/foggy and clear/gt folders inside {data_dir}. "
            "Create 'hazy/' and 'clear/' subfolders with sample images."
        )
    return hazy_dirs, clear_dirs


def main():
    parser = argparse.ArgumentParser(description="Train MobileNetV3-Small Fog Classifier")
    parser.add_argument("--data-dir", required=True, help="Directory containing hazy/ and clear/ folders")
    parser.add_argument("--max-per-class", type=int, default=400, help="Max images per class (keeps CPU training fast)")
    parser.add_argument("--epochs", type=int, default=6, help="Training epochs")
    parser.add_argument("--batch-size", type=int, default=16, help="Batch size")
    parser.add_argument("--lr", type=float, default=1e-3, help="Learning rate")
    parser.add_argument(
        "--out",
        default=str(Path(__file__).resolve().parent.parent / "models" / "mobilenet_v3_small_fog.pth"),
        help="Output .pth weights path",
    )
    args = parser.parse_args()

    random.seed(42)
    torch.manual_seed(42)
    torch.set_num_threads(max(1, min(4, os.cpu_count() or 2)))

    data_dir = Path(args.data_dir)
    hazy_dirs, clear_dirs = find_split_dirs(data_dir)

    hazy_imgs: list[Path] = []
    for d in hazy_dirs:
        hazy_imgs.extend(collect_images(d, args.max_per_class))
    random.shuffle(hazy_imgs)
    hazy_imgs = hazy_imgs[:args.max_per_class]

    clear_imgs: list[Path] = []
    for d in clear_dirs:
        clear_imgs.extend(collect_images(d, args.max_per_class))
    random.shuffle(clear_imgs)
    clear_imgs = clear_imgs[:args.max_per_class]
    print(f"[FOG TRAIN] Loaded {len(hazy_imgs)} hazy images and {len(clear_imgs)} clear images.")

    all_samples = [(p, 1) for p in hazy_imgs] + [(p, 0) for p in clear_imgs]
    random.shuffle(all_samples)

    split = max(1, int(0.8 * len(all_samples)))
    train_samples = all_samples[:split]
    val_samples = all_samples[split:] or all_samples[:1]

    train_tf = transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.RandomHorizontalFlip(),
        transforms.ColorJitter(brightness=0.1, contrast=0.1),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
    ])
    val_tf = transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
    ])

    train_loader = DataLoader(FogDataset(train_samples, train_tf), batch_size=args.batch_size, shuffle=True)
    val_loader = DataLoader(FogDataset(val_samples, val_tf), batch_size=args.batch_size, shuffle=False)

    model = models.mobilenet_v3_small(weights=models.MobileNet_V3_Small_Weights.DEFAULT)
    # Freeze early feature layers for fast CPU fine-tuning
    for param in model.features[:-2].parameters():
        param.requires_grad = False
    model.classifier[3] = nn.Linear(model.classifier[3].in_features, 2)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model.to(device)
    print(f"[FOG TRAIN] Training on device={device} for {args.epochs} epochs...")

    criterion = nn.CrossEntropyLoss()
    optimizer = torch.optim.AdamW(filter(lambda p: p.requires_grad, model.parameters()), lr=args.lr)

    best_acc = 0.0
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)

    for epoch in range(1, args.epochs + 1):
        model.train()
        running_loss = 0.0
        for imgs, labels in train_loader:
            imgs, labels = imgs.to(device), labels.to(device)
            optimizer.zero_grad()
            loss = criterion(model(imgs), labels)
            loss.backward()
            optimizer.step()
            running_loss += loss.item() * imgs.size(0)

        model.eval()
        correct, total = 0, 0
        with torch.inference_mode():
            for imgs, labels in val_loader:
                imgs, labels = imgs.to(device), labels.to(device)
                preds = model(imgs).argmax(dim=1)
                correct += (preds == labels).sum().item()
                total += labels.size(0)

        val_acc = correct / max(1, total)
        print(f"Epoch {epoch}/{args.epochs} | loss={running_loss/max(1,len(train_samples)):.4f} | val_acc={val_acc:.3f}")
        if val_acc >= best_acc:
            best_acc = val_acc
            torch.save(model.state_dict(), out_path)

    print(f"[FOG TRAIN] Saved best model (val_acc={best_acc:.3f}) to {out_path}")


if __name__ == "__main__":
    main()
