import argparse
import json
from pathlib import Path

import cv2
import numpy as np


def read(path):
    image = cv2.imdecode(np.fromfile(path, dtype=np.uint8), cv2.IMREAD_GRAYSCALE)
    if image is None:
        raise ValueError('Could not decode a training image')
    return image


def region(path, reference=False):
    image = read(path)
    if not reference:
        h, w = image.shape
        return cv2.resize(image[int(h * .20):int(h * .77), int(w * .12):int(w * .79)], (320, 176))
    # Keep the fixed printed English and Arabic labels from the supplied photo.
    # The portrait and the personal values are outside these crops.
    image = cv2.resize(image, (1516, 870))
    left = np.vstack([image[360:389, 55:175],image[469:500, 55:175],image[572:603, 55:175]])
    middle = image[307:722, 514:605]
    right = image[241:680, 969:1094]
    return np.hstack([cv2.resize(panel, (106, 176)) for panel in (left, middle, right)])


def variant(image, rng, condition):
    result = image.copy()
    h, w = result.shape
    angle = rng.uniform(-3, 3)
    matrix = cv2.getRotationMatrix2D((w / 2, h / 2), angle, rng.uniform(.97, 1.04))
    result = cv2.warpAffine(result, matrix, (w, h), borderMode=cv2.BORDER_REFLECT_101)
    result = np.clip(result.astype(float) * rng.uniform(.82, 1.12) + rng.uniform(-7, 9), 0, 255).astype('uint8')
    if condition in ('blur', 'low_resolution', 'mixed'):
        if condition == 'low_resolution':
            factor = rng.uniform(.21, .38)
            result = cv2.resize(cv2.resize(result, None, fx=factor, fy=factor, interpolation=cv2.INTER_AREA), (w, h))
        else:
            result = cv2.GaussianBlur(result, (0, 0), rng.uniform(2.2, 4.5))
    if condition in ('glare', 'mixed'):
        xx, yy = np.meshgrid(np.arange(w), np.arange(h))
        glare = np.exp(-(((xx - rng.uniform(.30, .74) * w) / (w * .44)) ** 2 + ((yy - h * .48) / (h * .51)) ** 2) * 1.4)
        strength = glare * rng.uniform(.80, 1.04)
        result = np.clip(result * (1 - strength) + 255 * strength, 0, 255).astype('uint8')
    if condition == 'jpeg':
        _, encoded = cv2.imencode('.jpg', result, [cv2.IMWRITE_JPEG_QUALITY, int(rng.integers(42, 77))])
        result = cv2.imdecode(encoded, cv2.IMREAD_GRAYSCALE)
    return result


def features(image):
    normalized = image.astype(np.float32) / 255
    laplacian = cv2.Laplacian(normalized, cv2.CV_32F)
    gradient = cv2.magnitude(cv2.Sobel(normalized, cv2.CV_32F, 1, 0), cv2.Sobel(normalized, cv2.CV_32F, 0, 1))
    tiles = [part for row in np.array_split(normalized, 3) for part in np.array_split(row, 4, axis=1)]
    tile_sharpness = [np.var(cv2.Laplacian(tile, cv2.CV_32F)) for tile in tiles]
    return [float(x) for x in [np.var(laplacian),np.mean(abs(laplacian)),np.mean(gradient),np.quantile(gradient,.85),
            np.std(normalized),np.quantile(normalized,.95)-np.quantile(normalized,.05), np.mean(normalized > .94),
            *np.quantile(tile_sharpness,[.15,.5,.85])]]


def examples(image, seed, repeats, inherently_unclear=False):
    rng=np.random.default_rng(seed)
    for condition in ('clean','jpeg','blur','low_resolution','glare','mixed'):
        for _ in range(repeats):
            yield features(variant(image,rng,condition)), int(not inherently_unclear and condition in ('clean','jpeg')), condition


def fit(rows):
    x=np.array([row[0] for row in rows]); y=np.array([row[1] for row in rows]); mean=x.mean(0); scale=x.std(0)+1e-7
    x=(x-mean)/scale; design=np.c_[x,np.ones(len(x))]; w=np.zeros(design.shape[1]); counts=np.bincount(y)
    weights=len(y)/(2*counts[y]); regularizer=np.r_[np.full(x.shape[1],.018),0.]
    for _ in range(1500):
        p=1/(1+np.exp(-np.clip(design@w,-30,30)))
        w-=.16*(design.T@((p-y)*weights)/len(y)+regularizer*w)
    return mean,scale,w


def score(rows, model):
    mean,scale,w=model
    x=np.array([row[0] for row in rows]); y=np.array([row[1] for row in rows]); results={}
    decisions=(np.c_[(x-mean)/scale,np.ones(len(x))]@w >= 0).astype(int)
    for category in ('all','clean','jpeg','blur','low_resolution','glare','mixed'):
        selected=np.array([category=='all' or row[2]==category for row in rows])
        a,b=y[selected],decisions[selected]
        results[category]={'total':int(len(a)),'correct':int(sum(a==b)),'false_pass':int(sum((a==0)&(b==1))),
                           'false_retake':int(sum((a==1)&(b==0)))}
    return results


def guarded_score(rows, before, after):
    x=np.array([row[0] for row in rows]); y=np.array([row[1] for row in rows])
    def predict(model):
        mean,scale,w=model
        return np.c_[(x-mean)/scale,np.ones(len(x))]@w >= 0
    old,new=predict(before),predict(after)
    automatic=old==new
    return {'total':len(rows),'review':int(sum(~automatic)),'automatic_correct':int(sum(automatic & (new==y))),
            'false_pass':int(sum(automatic & new & (y==0))),'false_retake':int(sum(automatic & ~new & (y==1)))}


def margin(rows, model):
    mean,scale,w=model
    x=np.array([row[0] for row in rows]); return np.c_[(x-mean)/scale,np.ones(len(x))]@w


def calibration(card_groups, reference_rows):
    observed=[]
    for fold in range(3):
        fit_rows=[row for index,group in enumerate(card_groups) if index%3!=fold for row in group]
        validation=[row for index,group in enumerate(card_groups) if index%3==fold for row in group]
        before,after=margin(validation,fit(fit_rows)),margin(validation,fit(fit_rows+reference_rows))
        observed.extend(zip(np.minimum(before,after),np.maximum(before,after),[row[1] for row in validation]))
    lower_scores,upper_scores,y=np.array(observed).T
    accept=float(np.quantile(lower_scores[y==0],.99)); retake=float(np.quantile(upper_scores[y==1],.03))
    return max(0.,accept),min(0.,retake)


def calibrated_score(rows, baseline, candidate, thresholds):
    before,after=margin(rows,baseline),margin(rows,candidate)
    y=np.array([row[1] for row in rows]); accept,retake=thresholds
    passed=np.minimum(before,after)>accept; rejected=np.maximum(before,after)<retake
    return {'total':len(rows),'review':int(sum(~(passed|rejected))),
            'automatic_correct':int(sum((passed&(y==1))|(rejected&(y==0)))),
            'false_pass':int(sum(passed&(y==0))),'false_retake':int(sum(rejected&(y==1)))}


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('dataset',type=Path)
    parser.add_argument('reference',type=Path)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    rows=json.loads((args.dataset/'manifest.json').read_text(encoding='utf-8')); train=[]; test=[]; groups=[]
    for index,row in enumerate(rows):
        data=train if row['split']=='train' else test
        card=list(examples(region(args.dataset/row['file']),100+index,12,row['case']=='unclear'))
        data.extend(card)
        if row['split']=='train':groups.append(card)
    reference=region(args.reference,True)
    extra=list(examples(reference,271,28))
    stress=list(examples(reference,941,15))
    baseline=fit(train); candidate=fit(train+extra)
    thresholds=calibration(groups,extra)
    args.output.mkdir(parents=True,exist_ok=True)
    np.savez_compressed(args.output/'quality-candidate.npz',mean=candidate[0],scale=candidate[1],weights=candidate[2],
                        baseline_mean=baseline[0],baseline_scale=baseline[1],baseline_weights=baseline[2],
                        accept_threshold=thresholds[0],retake_threshold=thresholds[1])
    results={'train_cards_synthetic':len(groups),'independent_cards_synthetic':sum(row['split']=='test' for row in rows),'synthetic_train_variants':len(train),
       'reference_train_variants':len(extra),'independent_heldout':{'baseline':score(test,baseline),'candidate':score(test,candidate)},
       'same_capture_stress':{'baseline':score(stress,baseline),'candidate':score(stress,candidate)},
       'agreement_gate':{'independent_heldout':guarded_score(test,baseline,candidate),'same_capture_stress':guarded_score(stress,baseline,candidate)},
       'calibration':{'folds':3,'accept_threshold':thresholds[0],'retake_threshold':thresholds[1],
           'independent_heldout':calibrated_score(test,baseline,candidate,thresholds),
           'same_capture_stress':calibrated_score(stress,baseline,candidate,thresholds)}}
    (args.output/'metrics.json').write_text(json.dumps(results,indent=2),encoding='utf-8')
    print(json.dumps({key:{model:detail['all'] for model,detail in results[key].items()} for key in ('independent_heldout','same_capture_stress')}))


if __name__=='__main__':
    main()
