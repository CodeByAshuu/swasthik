
import pandas as pd
import numpy as np
import random
from pathlib import Path

random.seed(42)
np.random.seed(42)

DATA_DIR = Path(__file__).resolve().parent
TOTAL_PATIENTS = 100


def generate_patient_data():

    symptoms_list = [
        "Fever", "Cough", "Headache", "Fatigue",
        "Sore throat", "Nausea", "Abdominal pain",
        "Body ache", "Dizziness", "Joint pain",
        "Skin rash", "Diarrhea"
    ]

    history_list = [
        "Diabetes", "Hypertension", "Asthma",
        "Thyroid disorder", "Heart disease",
        "Migraine", "None"
    ]

    medicine_list = [
        "Paracetamol", "Cetirizine", "Metformin",
        "Amlodipine", "Levothyroxine",
        "Omeprazole", "None"
    ]

    allergy_list = [
        "None known", "Penicillin", "Dust",
        "Pollen", "Peanuts", "Latex"
    ]

    data = []

    for i in range(1, TOTAL_PATIENTS + 1):
        patient = {
            "patient_id": f"SW{i:03d}",
            "age": random.randint(1, 90),
            "symptoms": ", ".join(
                random.sample(symptoms_list, random.randint(1, 3))
            ),
            "medical_history": random.choice(history_list),
            "medicines": random.choice(medicine_list),
            "allergies": random.choice(allergy_list),
            "symptom_duration_days": random.randint(1, 30)
        }

        data.append(patient)

    df = pd.DataFrame(data)
    print("\nPatient dataset generated successfully!")

    return df


def introduce_missing_values(df):

    columns = [
        "age", "symptoms", "medical_history",
        "medicines", "allergies"
    ]

    for column in columns:
        missing_indices = random.sample(list(df.index), 5)
        df.loc[missing_indices, column] = np.nan

    print("\nMissing values introduced:")
    print(df.isnull().sum())

    return df


def clean_dataset(df):

    cleaned_df = df.copy()

    cleaned_df["age"] = cleaned_df["age"].fillna(
        cleaned_df["age"].median()
    )

    categorical_columns = [
        "symptoms", "medical_history",
        "medicines", "allergies"
    ]

    for column in categorical_columns:
        cleaned_df[column] = (
            cleaned_df[column]
            .fillna("Not reported")
            .str.strip()
        )

    cleaned_df.drop_duplicates(inplace=True)

    print("\nData cleaning completed!")

    return cleaned_df


def validate_dataset(df):

    print("\nDATA QUALITY REPORT")

    duplicate_ids = df["patient_id"].duplicated().sum()
    invalid_ages = (~df["age"].between(1, 90)).sum()
    invalid_duration = (
        ~df["symptom_duration_days"].between(1, 30)
    ).sum()
    missing_values = df.isnull().sum().sum()
    unique_ids = df["patient_id"].nunique()

    print("Total patients:", len(df))
    print("Duplicate patient IDs:", duplicate_ids)
    print("Invalid ages:", invalid_ages)
    print("Invalid symptom durations:", invalid_duration)
    print("Missing values:", missing_values)
    print("Unique patient IDs:", unique_ids)

    return (
        duplicate_ids == 0
        and invalid_ages == 0
        and invalid_duration == 0
        and missing_values == 0
        and unique_ids == len(df)
    )


def export_datasets(raw_df, cleaned_df):

    raw_df.to_csv(DATA_DIR / "patients_raw.csv", index=False)

    cleaned_df.to_csv(
        DATA_DIR / "patients_cleaned.csv",
        index=False
    )

    cleaned_df.to_json(
        DATA_DIR / "patients_cleaned.json",
        orient="records",
        indent=4
    )

    print("\nDatasets exported successfully!")


def main():

    print("\nSWASTHIK PATIENT DATASET")

    raw_df = generate_patient_data()
    raw_df = introduce_missing_values(raw_df)

    print("\nRaw dataset preview:")
    print(raw_df.head())
    print("\nRaw dataset shape:", raw_df.shape)

    cleaned_df = clean_dataset(raw_df)

    is_valid = validate_dataset(cleaned_df)

    export_datasets(raw_df, cleaned_df)

    print("\nFinal dataset shape:", cleaned_df.shape)

    if is_valid:
        print("\nSUCCESS: Dataset passed all quality checks!")
    else:
        print("\nWARNING: Please review the data quality report.")

    print("\nProcess completed!")


if __name__ == "__main__":
    main()
