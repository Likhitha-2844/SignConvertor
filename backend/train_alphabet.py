"""CLI helper to train and activate the SignConnect Alphabet BiLSTM model.

Usage:
    python train_alphabet.py --epochs 100 --batch-size 16
"""
import argparse
import os
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE_DIR))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

import django
django.setup()

from accounts.models import User
from ml.trainer import create_and_run_training


def main():
    parser = argparse.ArgumentParser(description="Train SignConnect BiLSTM model")
    parser.add_argument("--type", choices=["alphabet", "word"], default="alphabet")
    parser.add_argument("--epochs", type=int, default=100)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--no-activate", action="store_true")
    parser.add_argument("--no-augment", action="store_true")
    args = parser.parse_args()

    admin = User.objects.filter(role="admin").first() or User.objects.filter(is_superuser=True).first()
    print(f"Starting {args.type} BiLSTM training (epochs={args.epochs}, batch_size={args.batch_size})...")
    record = create_and_run_training(
        model_type=args.type,
        started_by=admin,
        epochs=args.epochs,
        batch_size=args.batch_size,
        auto_activate=not args.no_activate,
        use_augmentation=not args.no_augment,
        background=False,
    )
    print(f"Version: {record.version}")
    print(f"Status:  {record.status}")
    if record.status == "completed":
        print(f"Split:   {record.split_strategy} (train={record.train_count}, val={record.val_count}, test={record.test_count})")
        print(f"Acc:     train={record.train_accuracy:.4f}, val={record.val_accuracy:.4f}, test={record.test_accuracy:.4f}")
        print(f"F1:      macro={record.macro_f1:.4f}, weighted={record.weighted_f1:.4f}")
        print(f"Active:  {record.is_active}")
        print(f"Model:   {record.model_path}")
    else:
        print(f"ERROR:   {record.error_message}")
        sys.exit(1)


if __name__ == "__main__":
    main()
